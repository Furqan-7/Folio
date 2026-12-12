import {
  aiJobs,
  announceSubmission,
  audioJobs,
  authors,
  books,
  bookSubmissions,
  chapters,
  eq,
  refreshBookRights,
  sql,
  and,
  type ImportLogEntry,
} from "@folio/db";
import { readingMinutes, slugify, submissionLicense, submissionRights, VOICES, type SubmissionJobData } from "@folio/shared";
import { randomUUID } from "node:crypto";
import { EpubError } from "../epub/parse";
import { readSubmissionFile, type SubmissionContext } from "./check";
import { PdfError } from "./pdf";

export interface Enqueue {
  ai(aiJobId: string): Promise<void>;
  audio(audioJobId: string): Promise<void>;
  newBook(bookId: string): Promise<void>;
}

/**
 * Adds an approved submission to the library: chapters, cover, author and rights, credited to the
 * uploader. It goes public at once if the rights check passes (it should: the checks already ran
 * and an admin approved it); otherwise it waits as a draft for an admin.
 */
export async function runSubmissionImport(
  ctx: SubmissionContext & { enqueue: Enqueue },
  job: Extract<SubmissionJobData, { kind: "import" }>,
): Promise<{ status: "done" | "failed"; bookId?: string; error?: string }> {
  const { db } = ctx;
  const sub = await db.query.bookSubmissions.findFirst({ where: eq(bookSubmissions.id, job.submissionId) });
  if (!sub) return { status: "failed", error: "Submission not found." };
  if (sub.status !== "approved") return { status: "failed", error: `Submission is ${sub.status}, not approved.` };
  if (sub.bookId) return { status: "done", bookId: sub.bookId };

  const fail = async (error: string) => {
    await db.update(bookSubmissions).set({ importError: error }).where(eq(bookSubmissions.id, sub.id));
    await announceSubmission(db, ctx.mailer, ctx.webUrl, sub.id, "import_failed");
    return { status: "failed" as const, error };
  };

  let read;
  try {
    read = await readSubmissionFile(sub.fileType, await ctx.storage.getPrivate(sub.fileUrl));
  } catch (err) {
    return fail(err instanceof EpubError || err instanceof PdfError ? err.message : `Couldn't read the file: ${(err as Error).message}`);
  }
  if (!read.chapters.length) return fail("The file has no readable text.");

  const rights = submissionRights(sub.rightsDetails);
  const { license, licenseUrl } = submissionLicense(rights);

  // The author: an existing record keeps the dates an admin may have checked; a new one takes the declared year.
  const authorSlug = slugify(sub.author) || "anonymous";
  let author = await db.query.authors.findFirst({ where: eq(authors.slug, authorSlug) });
  if (!author) [author] = await db.insert(authors).values({ name: sub.author, slug: authorSlug }).returning();
  if (author!.deathYear == null && rights.type === "public_domain") {
    [author] = await db
      .update(authors)
      .set({ deathYear: rights.authorDeathYear, deathYearSource: "submission" })
      .where(eq(authors.id, author!.id))
      .returning();
  }

  const bookId = randomUUID();
  const run = sub.id.slice(0, 8);
  let coverUrl: string | null = null;
  if (sub.coverUrl) {
    const ext = sub.coverUrl.split(".").pop()!;
    const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
    coverUrl = await ctx.storage.putPublic(`books/${bookId}/covers/${run}.${ext}`, await ctx.storage.getPrivate(sub.coverUrl), mime);
  } else if (read.cover) {
    coverUrl = await ctx.storage.putPublic(`books/${bookId}/covers/${run}.${read.cover.ext}`, read.cover.data, read.cover.mediaType);
  }

  const chapterRows: (typeof chapters.$inferInsert)[] = [];
  for (const [i, c] of read.chapters.entries()) {
    const n = i + 1;
    const textUrl = await ctx.storage.putPublic(`books/${bookId}/${run}/chapters/${String(n).padStart(3, "0")}.html`, c.html, "text/html; charset=utf-8");
    chapterRows.push({ bookId, number: n, title: c.title, textUrl, wordCount: c.wordCount });
  }

  const slug = await uniqueSlug(sub.title, authorSlug);
  const notes = [
    `[${new Date().toISOString().slice(0, 10)}] From submission ${sub.id}: declared ${rights.type.replace("_", " ")}.`,
    rights.type === "public_domain" ? `Declared: published ${rights.publicationYear}; author died ${rights.authorDeathYear}.` : null,
    sub.checkResults?.openLibrary?.note ? `Open Library: ${sub.checkResults.openLibrary.note}` : null,
  ].filter(Boolean);
  await db.transaction(async (tx) => {
    await tx.insert(books).values({
      id: bookId,
      slug,
      title: sub.title,
      authorId: author!.id,
      translatorName: rights.type === "public_domain" ? (rights.translatorName ?? null) : null,
      translatorDeathYear: rights.type === "public_domain" ? (rights.translatorDeathYear ?? null) : null,
      description: sub.description ?? read.description ?? null,
      coverUrl,
      language: sub.language,
      genreIds: sub.genreIds,
      wordCount: read.words,
      readingMinutes: readingMinutes(read.words),
      chapterCount: chapterRows.length,
      publicationYear: rights.type === "public_domain" ? rights.publicationYear : null,
      source: "submission",
      sourceId: sub.id,
      license,
      licenseUrl,
      rightsNotes: notes.join("\n"),
      originalFileKey: sub.fileUrl,
      addedByUserId: sub.userId,
      status: "draft",
    });
    await tx.insert(chapters).values(chapterRows);
  });

  const check = await refreshBookRights(db, bookId);
  await db.update(bookSubmissions).set({ bookId, importError: check?.publishable ? null : `Added as a draft: ${check?.summary}` }).where(eq(bookSubmissions.id, sub.id));
  if (!check?.publishable) return { status: "done", bookId };

  await db.update(books).set({ status: "published", publishedAt: new Date() }).where(eq(books.id, bookId));
  await announceSubmission(db, ctx.mailer, ctx.webUrl, sub.id, "live");
  await ctx.enqueue.newBook(bookId).catch((err) => console.error("[submission] new book alerts", err));

  // Summaries and narration, if the reviewer asked for them. Summaries still wait for review.
  const log: ImportLogEntry[] = [{ at: new Date().toISOString(), level: "info", message: `Queued on approval of submission ${sub.id}.` }];
  if (job.summaries) {
    for (const kind of ["summaries", "index"] as const) {
      const [j] = await db.insert(aiJobs).values({ bookId, kind, params: kind === "summaries" ? { redo: false } : {}, createdByUserId: sub.reviewerId, log }).returning();
      await ctx.enqueue.ai(j!.id).catch((err) => console.error("[submission] queue AI", err));
    }
  }
  if (job.voiceId && VOICES.some((v) => v.id === job.voiceId)) {
    const [j] = await db.insert(audioJobs).values({ bookId, voiceId: job.voiceId, createdByUserId: sub.reviewerId, log }).returning();
    await ctx.enqueue.audio(j!.id).catch((err) => console.error("[submission] queue audio", err));
  }
  return { status: "done", bookId };

  async function uniqueSlug(title: string, authorPart: string): Promise<string> {
    const base = slugify(title) || "untitled";
    for (const c of [base, `${base}-${authorPart}`.slice(0, 90)]) {
      const taken = await db.query.books.findFirst({ where: eq(books.slug, c), columns: { id: true } });
      if (!taken) return c;
    }
    const like = await db.select({ n: sql<number>`count(*)::int` }).from(books).where(and(sql`${books.slug} like ${`${base}-${authorPart}-%`}`));
    return `${base}-${authorPart}-${(like[0]?.n ?? 0) + 2}`.slice(0, 120);
  }
}
