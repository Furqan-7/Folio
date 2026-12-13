import type { Llm } from "@folio/ai";
import { AiError } from "@folio/ai";
import { and, announceSubmission, authors, books, bookSubmissions, eq, ne, sql, type Db, type PlainMailer } from "@folio/db";
import {
  AUTO_REJECT_CHECKS,
  CHECK_LABEL,
  checkRights,
  slugify,
  SUBMISSION_LIMITS,
  submissionRights,
  submissionRightsCheck,
  type CheckResult,
  type Creator,
  type SubmissionChecks,
} from "@folio/shared";
import type { Storage } from "@folio/storage";
import { z } from "zod";
import { EpubError, parseEpub, type ParsedChapter } from "../epub/parse";
import type { Fetcher } from "../sources/fetch";
import { lookupAuthorYears } from "../sources/open-library";
import { clamScan } from "./clamav";
import { parsePdf, PdfError } from "./pdf";

export interface SubmissionContext {
  db: Db;
  storage: Storage;
  fetcher: Fetcher;
  openLibraryLookup: boolean;
  llm: Llm | null;
  clamav: { host: string; port: number } | null;
  mailer: PlainMailer;
  webUrl: string;
}

export interface ReadBook {
  chapters: ParsedChapter[];
  words: number;
  pages?: number;
  emptyPages?: number;
  cover?: { data: Buffer; mediaType: string; ext: string } | null;
  description?: string | null;
  warnings: string[];
}

/** Opens an uploaded file. Throws EpubError or PdfError with a message for the uploader. */
export async function readSubmissionFile(type: "epub" | "pdf", data: Buffer): Promise<ReadBook> {
  if (type === "pdf") {
    const p = await parsePdf(data);
    const warnings = p.unreadable ? [...p.warnings, `${p.unreadable.toLocaleString("en")} characters in the PDF had no letter behind them and are missing from the text.`] : p.warnings;
    return { chapters: p.chapters, words: p.chapters.reduce((n, c) => n + c.wordCount, 0), pages: p.pages, emptyPages: p.emptyPages, warnings };
  }
  const e = await parseEpub(data);
  return { chapters: e.chapters, words: e.chapters.reduce((n, c) => n + c.wordCount, 0), cover: e.cover, description: e.description, warnings: e.warnings };
}

const norm = (s: string) => slugify(s).replace(/-/g, "");

const scanSchema = z.object({
  flagged: z.boolean(),
  categories: z.array(z.enum(["sexual", "violence", "hate", "self_harm", "illegal", "malware_or_spam", "other"])),
  reason: z.string(),
});

/** A few samples from the start, middle and end, so a long book costs the same as a short one to scan. */
function samples(chapters: ParsedChapter[]): string {
  const text = chapters.map((c) => c.html.replace(/<[^>]+>/g, " ")).join("\n").replace(/\s+/g, " ");
  const words = text.split(" ");
  const take = (from: number, n: number) => words.slice(Math.max(0, from), from + n).join(" ");
  if (words.length <= 3000) return text;
  return [take(0, 1200), take(Math.floor(words.length / 2) - 400, 800), take(words.length - 800, 800)].join("\n\n[…]\n\n");
}

/**
 * The automatic checks. A failed file, virus or copyright check rejects the submission on the spot,
 * with the reason; everything else goes to an admin with the results.
 */
export async function runSubmissionCheck(ctx: SubmissionContext, submissionId: string): Promise<{ status: string }> {
  const { db } = ctx;
  const sub = await db.query.bookSubmissions.findFirst({ where: eq(bookSubmissions.id, submissionId) });
  if (!sub) return { status: "missing" };
  if (!["submitted", "checking"].includes(sub.status)) return { status: sub.status };
  await db.update(bookSubmissions).set({ status: "checking" }).where(eq(bookSubmissions.id, submissionId));

  const results: CheckResult[] = [];
  const out: SubmissionChecks = { checkedAt: "", checks: results };
  const data = await ctx.storage.getPrivate(sub.fileUrl);

  // 1. The file opens and has text.
  let book: ReadBook | null = null;
  try {
    book = await readSubmissionFile(sub.fileType, data);
    out.words = book.words;
    out.chapters = book.chapters.length;
    out.pages = book.pages;
    if (book.chapters.length === 0) {
      results.push({ key: "file", status: "fail", detail: `The ${sub.fileType.toUpperCase()} opened, but no readable text was found in it.` });
    } else {
      const what = `${sub.fileType.toUpperCase()}${book.pages ? `, ${book.pages} pages` : ""}, ${book.chapters.length} ${book.chapters.length === 1 ? "chapter" : "chapters"}, ${book.words.toLocaleString("en")} words.`;
      results.push({ key: "file", status: "pass", detail: [what, ...book.warnings.slice(0, 3)].join(" ") });
    }
  } catch (err) {
    const msg = err instanceof EpubError || err instanceof PdfError ? err.message : `The file couldn't be read (${(err as Error).message}).`;
    results.push({ key: "file", status: "fail", detail: msg });
  }

  // 2. Virus scan.
  if (!ctx.clamav) {
    results.push({ key: "virus", status: "not_run", detail: "No virus scanner is set up (CLAMAV_HOST). Open the file with care." });
  } else {
    const scan = await clamScan(ctx.clamav.host, ctx.clamav.port, data);
    results.push(
      scan.status === "clean"
        ? { key: "virus", status: "pass", detail: "ClamAV found nothing." }
        : scan.status === "infected"
          ? { key: "virus", status: "fail", detail: `ClamAV found ${scan.signature}.` }
          : { key: "virus", status: "warn", detail: `The scan didn't run: ${scan.message}` },
    );
  }

  // 3. Already in the library, or the same file sent before.
  const sameBook = await db
    .select({ title: books.title, slug: books.slug, status: books.status })
    .from(books)
    .innerJoin(authors, eq(authors.id, books.authorId))
    .where(and(sql`regexp_replace(lower(${books.title}), '[^a-z0-9]', '', 'g') = ${norm(sub.title)}`, sql`regexp_replace(lower(${authors.name}), '[^a-z0-9]', '', 'g') = ${norm(sub.author)}`))
    .limit(1);
  const sameFile = sub.fileHash
    ? await db.query.bookSubmissions.findFirst({
        where: and(eq(bookSubmissions.fileHash, sub.fileHash), ne(bookSubmissions.id, sub.id)),
        columns: { id: true, status: true },
      })
    : null;
  if (sameBook[0]) {
    results.push({ key: "duplicate", status: "fail", detail: `“${sameBook[0].title}” by this author is already in the library (/books/${sameBook[0].slug}, ${sameBook[0].status}).` });
  } else if (sameFile) {
    results.push({ key: "duplicate", status: "warn", detail: `The same file was submitted before (submission ${sameFile.id}, ${sameFile.status}).` });
  } else {
    results.push({ key: "duplicate", status: "pass", detail: "No book with this title and author, and no identical file." });
  }

  // 4. Copyright: the declared dates against India and US rules, checked against Open Library.
  const rights = submissionRights(sub.rightsDetails);
  const declared = submissionRightsCheck(rights, sub.author);
  let rightsResult = declared.result;
  out.rights = declared.check;
  if (ctx.openLibraryLookup) {
    const notes: string[] = [];
    out.openLibrary = {};
    try {
      const ol = await lookupAuthorYears(ctx.fetcher, sub.author);
      out.openLibrary.authorDeathYear = ol?.deathYear ?? null;
      if (rights.type === "public_domain" && ol?.deathYear != null && ol.deathYear > rights.authorDeathYear) {
        const creators: Creator[] = [{ name: sub.author, role: "author", deathYear: ol.deathYear }];
        if (rights.translatorName) creators.push({ name: rights.translatorName, role: "translator", deathYear: rights.translatorDeathYear });
        const recheck = checkRights({ creators, publicationYear: rights.publicationYear });
        out.rights = recheck;
        if (!recheck.publishable) {
          rightsResult = {
            key: "rights",
            status: "fail",
            detail: `Open Library records ${sub.author}'s death as ${ol.deathYear}, not ${rights.authorDeathYear}. With that date the book isn't public domain in both India and the US. ${recheck.summary}`,
          };
        } else notes.push(`Open Library gives ${ol.deathYear} for the author's death, not ${rights.authorDeathYear}; it still passes.`);
      } else if (ol?.deathYear != null) {
        notes.push(`Open Library: ${sub.author} died in ${ol.deathYear}.`);
      } else if (rights.type === "public_domain") {
        notes.push("Open Library has no single author with this name and a death year; check the declared date.");
      }
      if (sub.isbn) {
        const raw = await ctx.fetcher(`https://openlibrary.org/isbn/${sub.isbn}.json`, { accept: "application/json" }).catch(() => null);
        const ed = raw ? (JSON.parse(raw.toString("utf8")) as { title?: string; publish_date?: string }) : null;
        out.openLibrary.isbnTitle = ed?.title ?? null;
        out.openLibrary.isbnYear = Number(ed?.publish_date?.match(/\d{4}/)?.[0]) || null;
        if (ed?.title) {
          notes.push(`ISBN ${sub.isbn} is “${ed.title}”${out.openLibrary.isbnYear ? ` (${out.openLibrary.isbnYear})` : ""}.`);
          if (rights.type === "public_domain") notes.push("An ISBN means a modern edition: its notes, introduction, translation or cover may be protected even if the text is not.");
        } else notes.push(`Open Library doesn't know ISBN ${sub.isbn}.`);
      }
    } catch (err) {
      notes.push(`Open Library couldn't be reached (${(err as Error).message}).`);
    }
    out.openLibrary.note = notes.join(" ");
    if (notes.length && rightsResult.status !== "fail") {
      rightsResult = { ...rightsResult, status: rightsResult.status === "pass" && notes.some((n) => /modern edition|no single author|couldn't/.test(n)) ? "warn" : rightsResult.status, detail: `${rightsResult.detail} ${notes.join(" ")}` };
    }
  }
  results.push(rightsResult);

  // 5. Content scan for harmful or adult content.
  if (!book?.chapters.length) {
    results.push({ key: "content", status: "not_run", detail: "No text to scan." });
  } else if (!ctx.llm) {
    results.push({ key: "content", status: "not_run", detail: "No AI key is set up (ANTHROPIC_API_KEY). Read a sample before approving." });
  } else {
    try {
      const { data: scan } = await ctx.llm.json({
        system:
          "You screen books submitted to a public reading app for a human moderator. Classic literature often depicts violence, war, crime and dark themes; that is fine. Flag only sexually explicit content, content that promotes violence, hatred or self-harm, illegal content, or text that is spam, malware instructions or not a book. Be brief.",
        prompt: `Title: ${sub.title}\nAuthor: ${sub.author}\n\nSamples from the book:\n\n${samples(book.chapters)}`,
        schema: scanSchema,
        maxTokens: 2000,
        effort: "low",
      });
      results.push(
        scan.flagged
          ? { key: "content", status: "warn", detail: `Flagged (${scan.categories.join(", ") || "other"}): ${scan.reason}` }
          : { key: "content", status: "pass", detail: `Nothing flagged in samples from the start, middle and end. ${scan.reason}` },
      );
    } catch (err) {
      results.push({ key: "content", status: "warn", detail: `The scan didn't finish: ${err instanceof AiError ? err.message : (err as Error).message}` });
    }
  }

  // 6. Quality: enough text, and not a scan of pictures.
  if (!book?.chapters.length) {
    results.push({ key: "quality", status: "not_run", detail: "No text to check." });
  } else if (book.words < SUBMISSION_LIMITS.minWords) {
    results.push({ key: "quality", status: "fail", detail: `Only ${book.words.toLocaleString("en")} words. A book needs at least ${SUBMISSION_LIMITS.minWords.toLocaleString("en")}.` });
  } else if (book.pages && book.emptyPages && book.emptyPages / book.pages > 0.3) {
    results.push({ key: "quality", status: "fail", detail: `${book.emptyPages} of ${book.pages} pages have no text: probably a scan. Send a PDF with real text, or an EPUB.` });
  } else {
    const shortChapters = book.chapters.filter((c) => c.wordCount < 30).length;
    results.push(
      shortChapters > book.chapters.length / 2
        ? { key: "quality", status: "warn", detail: `${shortChapters} of ${book.chapters.length} chapters are nearly empty. The text may be broken up badly.` }
        : { key: "quality", status: "pass", detail: `${book.words.toLocaleString("en")} words of text.` },
    );
  }

  out.checkedAt = new Date().toISOString();
  const blocking = results.filter((r) => r.status === "fail" && AUTO_REJECT_CHECKS.includes(r.key));
  const rejected = blocking.length > 0;
  await db
    .update(bookSubmissions)
    .set({
      status: rejected ? "rejected" : "in_review",
      checkResults: out,
      rejectReason: rejected ? blocking.map((b) => `${CHECK_LABEL[b.key]}: ${b.detail}`).join("\n") : null,
    })
    .where(eq(bookSubmissions.id, submissionId));
  await announceSubmission(db, ctx.mailer, ctx.webUrl, submissionId, rejected ? "rejected" : "in_review");
  return { status: rejected ? "rejected" : "in_review" };
}
