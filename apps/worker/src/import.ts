import {
  and,
  authors,
  books,
  chapters,
  eq,
  importJobs,
  refreshBookRights,
  sql,
  type Db,
  type ImportJob,
  type ImportLogEntry,
} from "@folio/db";
import { readingMinutes, slugify } from "@folio/shared";
import type { Storage } from "@folio/storage";
import { randomUUID } from "node:crypto";
import { EpubError, parseEpub, type ParsedEpub } from "./epub/parse";
import { FetchError, type Fetcher } from "./sources/fetch";
import { gutenbergSource, parseGutenbergRdf, type GutenbergAgent } from "./sources/gutenberg";
import { lookupAuthorYears } from "./sources/open-library";
import { standardEbooksSource } from "./sources/standard-ebooks";

export interface ImportContext {
  db: Db;
  storage: Storage;
  fetcher: Fetcher;
  gutenbergMirrorUrl: string;
  openLibraryLookup: boolean;
}

export interface ImportOutcome {
  status: "done" | "failed" | "retry";
  bookId?: string;
  error?: string;
}

interface SourceResult {
  sourceId: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string | null;
  sourceSaysUsPublicDomain: boolean;
  epub: Buffer;
  parsed: ParsedEpub;
  authorYears: Partial<GutenbergAgent> | null;
  translator: GutenbergAgent | null;
  subjects: string[];
  notes: string[];
}

/**
 * Imports one book: download, parse, store chapters and cover, record the book as a draft, and run
 * the rights check. A book never goes public from here: an admin publishes it once the check passes.
 *
 * `isLastAttempt` tells it whether a failure that might pass later should be retried by the queue.
 */
export async function runImport(ctx: ImportContext, importJobId: string, isLastAttempt = true): Promise<ImportOutcome> {
  const { db } = ctx;
  const job = await db.query.importJobs.findFirst({ where: eq(importJobs.id, importJobId) });
  if (!job) return { status: "failed", error: "Import job not found." };
  if (job.status === "done") return { status: "done", bookId: job.bookId ?? undefined };

  const log: ImportLogEntry[] = [...job.log];
  const note = (message: string, level: ImportLogEntry["level"] = "info") => log.push({ at: new Date().toISOString(), level, message });
  const save = (patch: Partial<ImportJob>) => db.update(importJobs).set({ ...patch, log }).where(eq(importJobs.id, importJobId));

  note("Started.");
  await save({ status: "running", error: null });

  try {
    // One copy of each source edition. Re-importing would orphan readers' highlights and progress.
    const sourceId = sourceIdFor(job);
    if (sourceId) {
      const existing = await db.query.books.findFirst({
        where: and(eq(books.source, job.source), eq(books.sourceId, sourceId)),
        columns: { id: true, title: true },
      });
      if (existing) {
        throw new SourceError(`Already in the library as “${existing.title}” (book ${existing.id}). Edit that book instead of importing it again.`);
      }
    }
    const src = await fetchSource(ctx, job, note);
    const { parsed } = src;
    for (const w of parsed.warnings) note(w, "warn");
    note(`Parsed “${parsed.title}”: ${parsed.chapters.length} chapters, ${parsed.chapters.reduce((n, c) => n + c.wordCount, 0).toLocaleString("en")} words.`);

    const authorName = parsed.authors[0] ?? "Anonymous";
    if (parsed.authors.length > 1) note(`Several authors listed (${parsed.authors.join(", ")}); filed under ${authorName}.`, "warn");
    const author = await findOrCreateAuthor(ctx, authorName, src.authorYears, note);

    // Storage keys carry the job id, so a re-import never overwrites files a CDN has cached.
    const bookId = randomUUID();
    const run = importJobId.slice(0, 8);
    await ctx.storage.putPrivate(`originals/${job.source}/${src.sourceId.replace(/\//g, "_")}-${run}.epub`, src.epub, "application/epub+zip");
    let coverUrl: string | null = null;
    if (parsed.cover) {
      coverUrl = await ctx.storage.putPublic(`books/${bookId}/covers/${run}.${parsed.cover.ext}`, parsed.cover.data, parsed.cover.mediaType);
    } else {
      note("No cover in the EPUB. Upload one in the admin panel.", "warn");
    }
    const chapterRows: (typeof chapters.$inferInsert)[] = [];
    for (const [i, c] of parsed.chapters.entries()) {
      const n = i + 1;
      const textUrl = await ctx.storage.putPublic(
        `books/${bookId}/${run}/chapters/${String(n).padStart(3, "0")}.html`,
        c.html,
        "text/html; charset=utf-8",
      );
      chapterRows.push({ bookId, number: n, title: c.title, textUrl, wordCount: c.wordCount });
    }

    const words = parsed.chapters.reduce((n, c) => n + c.wordCount, 0);
    const slug = await uniqueSlug(db, parsed.title, author.slug);
    await db.transaction(async (tx) => {
      await tx.insert(books).values({
        id: bookId,
        slug,
        title: parsed.title,
        subtitle: parsed.subtitle,
        authorId: author.id,
        translatorName: src.translator?.name ?? parsed.translators[0] ?? null,
        translatorDeathYear: src.translator?.deathYear ?? null,
        description: parsed.description,
        coverUrl,
        language: parsed.language.slice(0, 12),
        subjects: src.subjects.slice(0, 30),
        wordCount: words,
        readingMinutes: readingMinutes(words),
        chapterCount: chapterRows.length,
        source: job.source,
        sourceId: src.sourceId,
        sourceUrl: src.sourceUrl,
        license: src.license,
        licenseUrl: src.licenseUrl,
        sourceSaysUsPublicDomain: src.sourceSaysUsPublicDomain,
        rightsNotes: src.notes.join("\n") || null,
        originalFileKey: `originals/${job.source}/${src.sourceId.replace(/\//g, "_")}-${run}.epub`,
        status: "draft",
      });
      await tx.insert(chapters).values(chapterRows);
    });

    if (parsed.translators.length && !src.translator?.deathYear) {
      note(`Translated by ${parsed.translators.join(", ")}. Add the translator's death year before publishing.`, "warn");
    }
    const check = await refreshBookRights(db, bookId);
    note(
      check?.publishable ? "Rights check passed: public domain in India and the US. Ready to publish." : `Rights check: ${check?.summary}`,
      check?.publishable ? "info" : "warn",
    );
    note("Done.");
    await save({ status: "done", bookId });
    return { status: "done", bookId };
  } catch (err) {
    const retryable = err instanceof FetchError && err.retryable && !isLastAttempt;
    const message =
      err instanceof EpubError || err instanceof FetchError || err instanceof SourceError
        ? err.message
        : `Unexpected error: ${(err as Error).message}`;
    note(retryable ? `${message} Will retry.` : message, "error");
    await save({ status: retryable ? "queued" : "failed", error: retryable ? null : message });
    return { status: retryable ? "retry" : "failed", error: message };
  }
}

class SourceError extends Error {}

/** The source's own id for a job, worked out without downloading anything. null if the ref is invalid. */
function sourceIdFor(job: ImportJob): string | null {
  try {
    if (job.source === "standard_ebooks") return standardEbooksSource(job.sourceRef).sourceId;
    if (job.source === "gutenberg") {
      const id = Number(job.sourceRef);
      return Number.isInteger(id) && id > 0 ? gutenbergSource(id, "https://mirror.invalid").sourceId : null;
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchSource(ctx: ImportContext, job: ImportJob, note: (m: string, l?: ImportLogEntry["level"]) => void): Promise<SourceResult> {
  if (job.source === "standard_ebooks") {
    const se = standardEbooksSource(job.sourceRef);
    note(`Downloading ${se.epubUrl}`);
    const epub = await ctx.fetcher(se.epubUrl, { accept: "application/epub+zip" });
    const parsed = await parseEpub(epub);
    return {
      ...se,
      epub,
      parsed,
      authorYears: null,
      translator: null,
      subjects: parsed.subjects,
      notes: ["Standard Ebooks edition. Their work is dedicated to the public domain (CC0)."],
    };
  }

  if (job.source === "gutenberg") {
    const id = Number(job.sourceRef);
    if (!Number.isInteger(id) || id <= 0) throw new SourceError(`“${job.sourceRef}” is not a Gutenberg ebook number.`);
    const pg = gutenbergSource(id, ctx.gutenbergMirrorUrl);
    note(`Downloading the catalog record ${pg.rdfUrl}`);
    const record = parseGutenbergRdf((await ctx.fetcher(pg.rdfUrl, { accept: "application/rdf+xml" })).toString("utf8"));
    if (!record.usPublicDomain) {
      throw new SourceError(`Gutenberg lists this book as “${record.rights ?? "no rights statement"}”, not public domain in the US. Not imported.`);
    }
    note(`Downloading ${pg.epubUrl}`);
    const epub = await ctx.fetcher(pg.epubUrl, { accept: "application/epub+zip" });
    const parsed = await parseEpub(epub, { gutenberg: true });
    // The catalog record names people more reliably than the EPUB, and gives their dates.
    if (record.authors[0]) parsed.authors = record.authors.map((a) => a.name);
    if (record.translators.length) parsed.translators = record.translators.map((t) => t.name);
    if (record.language) parsed.language = record.language;
    if (record.title) parsed.title = record.title.split(": ")[0]!;
    return {
      sourceId: pg.sourceId,
      sourceUrl: pg.sourceUrl,
      license: pg.license,
      licenseUrl: pg.licenseUrl,
      sourceSaysUsPublicDomain: true,
      epub,
      parsed,
      authorYears: record.authors[0] ?? null,
      translator: record.translators[0] ?? null,
      subjects: record.subjects,
      notes: ["Project Gutenberg text. Their header, footer, license and name were removed, as their license requires when the name is not kept."],
    };
  }

  throw new SourceError(`Importing from ${job.source} is not supported yet.`);
}

async function findOrCreateAuthor(
  ctx: ImportContext,
  name: string,
  years: Partial<GutenbergAgent> | null,
  note: (m: string, l?: ImportLogEntry["level"]) => void,
) {
  const slug = slugify(name) || "anonymous";
  let author = await ctx.db.query.authors.findFirst({ where: eq(authors.slug, slug) });
  if (!author) {
    [author] = await ctx.db.insert(authors).values({ name, slug }).returning();
    note(`New author: ${name}.`);
  }
  if (author!.deathYear != null) return author!;

  let found: { birthYear: number | null; deathYear: number | null; source: string } | null =
    years?.deathYear != null ? { birthYear: years.birthYear ?? null, deathYear: years.deathYear, source: "gutenberg" } : null;
  if (!found && ctx.openLibraryLookup && name !== "Anonymous") {
    try {
      const ol = await lookupAuthorYears(ctx.fetcher, name);
      if (ol?.deathYear != null) found = { ...ol, source: "openlibrary" };
    } catch (err) {
      note(`Open Library lookup failed: ${(err as Error).message}`, "warn");
    }
  }
  if (!found) {
    note(`Death year of ${name} unknown. Add it in the admin panel; the book can't be published without it.`, "warn");
    return author!;
  }
  note(`${name}: died ${found.deathYear} (from ${found.source === "gutenberg" ? "the Gutenberg catalog" : "Open Library"}).`);
  const [updated] = await ctx.db
    .update(authors)
    .set({ birthYear: author!.birthYear ?? found.birthYear, deathYear: found.deathYear, deathYearSource: found.source })
    .where(eq(authors.id, author!.id))
    .returning();
  return updated!;
}

async function uniqueSlug(db: Db, title: string, authorSlug: string): Promise<string> {
  const base = slugify(title) || "untitled";
  const candidates = [base, `${base}-${authorSlug}`.slice(0, 90)];
  for (const c of candidates) {
    const taken = await db.query.books.findFirst({ where: eq(books.slug, c), columns: { id: true } });
    if (!taken) return c;
  }
  const like = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(books)
    .where(and(sql`${books.slug} like ${`${candidates[1]}-%`}`));
  return `${candidates[1]}-${(like[0]?.n ?? 0) + 2}`;
}
