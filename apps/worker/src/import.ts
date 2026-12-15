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
import { DEVANAGARI_LANGUAGES, PDF_IMPORT_LIMITS, readingMinutes, slugify, type PdfImportReport } from "@folio/shared";
import type { Storage } from "@folio/storage";
import { randomUUID } from "node:crypto";
import { EpubError, parseEpub, type ParsedEpub } from "./epub/parse";
import { FetchError, type Fetcher } from "./sources/fetch";
import { gutenbergSource, parseGutenbergRdf, type GutenbergAgent } from "./sources/gutenberg";
import { lookupAuthorYears } from "./sources/open-library";
import { downloadStandardEbooksEpub, standardEbooksSource } from "./sources/standard-ebooks";
import { parsePdf, PdfError } from "./submissions/pdf";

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
  sourceUrl: string | null;
  license: string;
  licenseUrl: string | null;
  sourceSaysUsPublicDomain: boolean;
  /** The original file: an EPUB to keep, or (for an uploaded PDF) the key it is already stored under. */
  original: { epub: Buffer } | { storedAt: string };
  parsed: ParsedEpub;
  authorYears: Partial<GutenbergAgent> | null;
  /** Where the author's dates came from, for the author record. */
  authorYearsSource: string;
  translator: GutenbergAgent | null;
  publicationYear: number | null;
  subjects: string[];
  notes: string[];
  /** PDF imports: what the conversion found. */
  report?: PdfImportReport;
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
  // Postgres can't store NUL in JSON; text from a damaged file can carry it into a message.
  const note = (message: string, level: ImportLogEntry["level"] = "info") => log.push({ at: new Date().toISOString(), level, message: message.replace(/\u0000/g, "") });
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
    const author = await findOrCreateAuthor(ctx, authorName, src.authorYears, src.authorYearsSource, note);

    // Storage keys carry the job id, so a re-import never overwrites files a CDN has cached.
    const bookId = randomUUID();
    const run = importJobId.slice(0, 8);
    let originalFileKey: string;
    if ("storedAt" in src.original) {
      originalFileKey = src.original.storedAt;
    } else {
      originalFileKey = `originals/${job.source}/${src.sourceId.replace(/\//g, "_")}-${run}.epub`;
      await ctx.storage.putPrivate(originalFileKey, src.original.epub, "application/epub+zip");
    }
    let coverUrl: string | null = null;
    if (parsed.cover) {
      coverUrl = await ctx.storage.putPublic(`books/${bookId}/covers/${run}.${parsed.cover.ext}`, parsed.cover.data, parsed.cover.mediaType);
    } else {
      note(job.source === "pdf" ? "PDFs carry no cover. Upload one in the admin panel, or the book shows its title in type." : "No cover in the EPUB. Upload one in the admin panel.", "warn");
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
        publicationYear: src.publicationYear,
        source: job.source,
        sourceId: src.sourceId,
        sourceUrl: src.sourceUrl,
        license: src.license,
        licenseUrl: src.licenseUrl,
        sourceSaysUsPublicDomain: src.sourceSaysUsPublicDomain,
        rightsNotes: src.notes.join("\n") || null,
        originalFileKey,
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
    if (job.source === "pdf") note("Converted once; readers get these chapters, never the PDF. Check them on the preview page before publishing.");
    note("Done.");
    await save({ status: "done", bookId, ...(src.report ? { report: src.report } : {}) });
    return { status: "done", bookId };
  } catch (err) {
    const retryable = err instanceof FetchError && err.retryable && !isLastAttempt;
    const message =
      err instanceof EpubError || err instanceof FetchError || err instanceof SourceError
        ? err.message
        : `Unexpected error: ${(err as Error).message}`;
    note(retryable ? `${message} Will retry.` : message, "error");
    await save({ status: retryable ? "queued" : "failed", error: retryable ? null : message, ...(err instanceof SourceError && err.report ? { report: err.report } : {}) });
    return { status: retryable ? "retry" : "failed", error: message };
  }
}

class SourceError extends Error {
  constructor(
    message: string,
    /** For a PDF that was read but can't be used: what the conversion found, shown with the error. */
    readonly report?: PdfImportReport,
  ) {
    super(message);
  }
}

/** The source's own id for a job, worked out without downloading anything. null if the ref is invalid. */
function sourceIdFor(job: ImportJob): string | null {
  if (job.source === "pdf") return job.fileHash;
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
    const epub = await downloadStandardEbooksEpub(ctx.fetcher, se.epubUrl);
    const parsed = await parseEpub(epub);
    return {
      ...se,
      original: { epub },
      parsed,
      authorYears: null,
      authorYearsSource: "standard_ebooks",
      translator: null,
      publicationYear: null,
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
      original: { epub },
      parsed,
      authorYears: record.authors[0] ?? null,
      authorYearsSource: "gutenberg",
      translator: record.translators[0] ?? null,
      publicationYear: null,
      subjects: record.subjects,
      notes: ["Project Gutenberg text. Their header, footer, license and name were removed, as their license requires when the name is not kept."],
    };
  }

  if (job.source === "pdf") return pdfSource(ctx, job, note);

  throw new SourceError(`Importing from ${job.source} is not supported yet.`);
}

/**
 * An uploaded PDF, converted once into chapters. The admin's details stand in for the metadata an
 * EPUB would carry; the rights check runs on the dates they gave.
 */
async function pdfSource(ctx: ImportContext, job: ImportJob, note: (m: string, l?: ImportLogEntry["level"]) => void): Promise<SourceResult> {
  const d = job.details;
  if (!job.fileKey || !job.fileHash || !d) throw new SourceError("This import has no PDF attached. Upload the file again.");
  note(`Converting “${job.sourceRef}”.`);
  let pdf;
  try {
    pdf = await parsePdf(await ctx.storage.getPrivate(job.fileKey));
  } catch (err) {
    throw new SourceError(err instanceof PdfError ? err.message : `The PDF couldn't be read: ${(err as Error).message}`);
  }
  const words = pdf.chapters.reduce((n, c) => n + c.wordCount, 0);
  const report: PdfImportReport = {
    pages: pdf.pages,
    emptyPages: pdf.emptyPages,
    chapters: pdf.chapters.length,
    words,
    headingsFound: !pdf.warnings.some((w) => w.startsWith("No chapter headings found")),
    shortChapters: pdf.chapters.filter((c) => c.wordCount < 150).length,
    unreadable: pdf.unreadable,
    warnings: pdf.warnings,
  };
  note(`${pdf.pages} pages; ${pdf.emptyPages} without text.`);
  if (pdf.pages && pdf.emptyPages / pdf.pages > PDF_IMPORT_LIMITS.maxEmptyPageShare) {
    throw new SourceError(
      `${pdf.emptyPages} of ${pdf.pages} pages have no text, so this looks like a scan (pictures of pages). Folio can't read scans; use a PDF whose text you can select, or an EPUB.`,
      report,
    );
  }
  if (!pdf.chapters.length || words < 200) throw new SourceError("No readable text found in this PDF.", report);
  if (DEVANAGARI_LANGUAGES.includes(d.language.slice(0, 2)) && pdf.latin > pdf.devanagari) {
    throw new SourceError(
      "This PDF's text isn't in Devanagari letters: it was made with an old Hindi font (such as Kruti Dev) that draws Hindi shapes over English letters, so the words can't be read out of it. Use a Unicode PDF, an EPUB, or the text from Hindi Wikisource.",
      report,
    );
  }
  if (pdf.unreadable > pdf.characters * PDF_IMPORT_LIMITS.maxUnreadableShare) {
    throw new SourceError(
      `${pdf.unreadable.toLocaleString("en")} characters in this PDF have no letter behind them (its fonts don't say which letters they draw), so words would be missing letters. This is common in Hindi PDFs. Use a Unicode PDF, an EPUB, or the text from another source.`,
      report,
    );
  }
  if (pdf.unreadable) note(`${pdf.unreadable} characters couldn't be read and were left out. Check the text on the preview page.`, "warn");
  if (report.shortChapters) note(`${report.shortChapters} chapters have under 150 words. Check them on the preview page.`, "warn");
  return {
    sourceId: job.fileHash,
    sourceUrl: null,
    license: "public-domain",
    licenseUrl: null,
    sourceSaysUsPublicDomain: false,
    original: { storedAt: job.fileKey },
    parsed: {
      title: d.title,
      subtitle: null,
      authors: [d.author],
      translators: d.translatorName ? [d.translatorName] : [],
      language: d.language,
      description: d.description,
      subjects: [],
      cover: null,
      chapters: pdf.chapters,
      warnings: pdf.warnings,
    },
    authorYears: d.authorDeathYear != null ? { deathYear: d.authorDeathYear, birthYear: null } : null,
    authorYearsSource: "admin",
    translator: d.translatorName ? { name: d.translatorName, birthYear: null, deathYear: d.translatorDeathYear } : null,
    publicationYear: d.publicationYear,
    subjects: [],
    notes: [
      `Uploaded PDF “${job.sourceRef}” (SHA-256 ${job.fileHash.slice(0, 12)}…), converted to text.`,
      d.publicationYear != null ? `Admin declared: first published ${d.publicationYear}.` : "First publication year not given.",
    ],
    report,
  };
}

async function findOrCreateAuthor(
  ctx: ImportContext,
  name: string,
  years: Partial<GutenbergAgent> | null,
  yearsSource: string,
  note: (m: string, l?: ImportLogEntry["level"]) => void,
) {
  const slug = slugify(name) || "anonymous";
  let author = await ctx.db.query.authors.findFirst({ where: eq(authors.slug, slug) });
  if (!author) {
    [author] = await ctx.db.insert(authors).values({ name, slug }).returning();
    note(`New author: ${name}.`);
  }
  if (author!.deathYear != null) {
    if (years?.deathYear != null && years.deathYear !== author!.deathYear) {
      note(`${name} is already recorded as dying in ${author!.deathYear}; kept that, not ${years.deathYear}. Edit the author if it's wrong.`, "warn");
    }
    return author!;
  }

  let found: { birthYear: number | null; deathYear: number | null; source: string } | null =
    years?.deathYear != null ? { birthYear: years.birthYear ?? null, deathYear: years.deathYear, source: yearsSource } : null;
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
  const from = { gutenberg: "the Gutenberg catalog", openlibrary: "Open Library", admin: "the upload form" }[found.source] ?? found.source;
  note(`${name}: died ${found.deathYear} (from ${from}).`);
  const [updated] = await ctx.db
    .update(authors)
    .set({ birthYear: author!.birthYear ?? found.birthYear, deathYear: found.deathYear, deathYearSource: found.source })
    .where(eq(authors.id, author!.id))
    .returning();
  return updated!;
}

async function uniqueSlug(db: Db, title: string, authorSlug: string): Promise<string> {
  const fromTitle = slugify(title);
  // A title with no Latin letters (Hindi, say) gives no slug; use the author and a short id instead.
  if (!fromTitle) {
    for (;;) {
      const c = `${authorSlug || "book"}-${randomUUID().slice(0, 6)}`;
      if (!(await db.query.books.findFirst({ where: eq(books.slug, c), columns: { id: true } }))) return c;
    }
  }
  const base = fromTitle;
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
