import { and, asc, audioTracks, bookChunks, books, chapters, desc, eq, gt, importJobs, or, sql, summaries, type Db, type ImportLogEntry } from "@folio/db";
import { chapterSplitSchema, chapterTitleSchema, PDF_IMPORT_LIMITS, pdfImportDetailsSchema, readingMinutes } from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { HttpError, requireAdmin } from "../app";
import { chapterBlocks, mergeChapters, retitleHeading, splitChapter, wordsIn } from "../lib/chapter-html";

const idParam = z.object({ id: z.uuid() });
const chapterParam = z.object({ id: z.uuid(), chapterId: z.uuid() });

/**
 * Admin PDF import and the preview step. An uploaded PDF is converted once, by the import worker,
 * into the same chapters every book uses; readers never get the PDF. Before a book's first
 * publication an admin can fix the conversion here: rename, split, merge or remove chapters.
 */
export const adminPdfRoutes: FastifyPluginAsync = async (app) => {
  const { db, storage, queue } = app.deps;

  app.addHook("onRequest", async (req) => {
    await requireAdmin(req);
  });

  // ─── Upload ───────────────────────────────────────────────────────────────

  app.post("/imports/pdf", { config: { rateLimit: { max: 120, timeWindow: "1 minute" } } }, async (req, reply) => {
    const admin = await requireAdmin(req);
    if (!req.isMultipart()) throw new HttpError(415, "Send the form as multipart/form-data.");
    let raw: string | undefined;
    let file: { data: Buffer; name: string } | undefined;
    for await (const part of req.parts({ limits: { fileSize: PDF_IMPORT_LIMITS.maxFileBytes, files: 1, fields: 2 } })) {
      if (part.type === "field") {
        if (part.fieldname === "details") raw = String(part.value);
        continue;
      }
      const data = await part.toBuffer();
      if (part.file.truncated) {
        throw new HttpError(413, `PDFs must be ${PDF_IMPORT_LIMITS.maxFileBytes / 1024 / 1024} MB or smaller.`, { file: "This file is too large." });
      }
      if (part.fieldname === "file" && data.length) file = { data, name: part.filename.replace(/[\r\n]/g, " ").slice(0, 200) || "book.pdf" };
    }
    if (!file) throw new HttpError(400, "Choose a PDF to upload.", { file: "Choose a PDF." });
    if (!file.data.subarray(0, 1024).toString("latin1").includes("%PDF-")) {
      throw new HttpError(400, "That file isn't a PDF.", { file: "This isn't a PDF file." });
    }
    let json: unknown;
    try {
      json = JSON.parse(raw ?? "");
    } catch {
      throw new HttpError(400, "The book's details were missing. Reload the page and try again.");
    }
    const details = pdfImportDetailsSchema.parse(json);

    const hash = createHash("sha256").update(file.data).digest("hex");
    const existing = await db.query.books.findFirst({ where: and(eq(books.source, "pdf"), eq(books.sourceId, hash)), columns: { id: true, title: true } });
    if (existing) throw new HttpError(409, `This PDF is already in the library as “${existing.title}”.`, { bookId: existing.id });
    const running = await db.query.importJobs.findFirst({
      where: and(eq(importJobs.fileHash, hash), or(eq(importJobs.status, "queued"), eq(importJobs.status, "running"))),
    });
    if (running) return reply.code(200).send({ import: running, duplicate: true });

    // Stored by content, so uploading the same file twice keeps one copy.
    const fileKey = `imports/pdf/${hash.slice(0, 32)}.pdf`;
    await storage.putPrivate(fileKey, file.data, "application/pdf");
    const mb = (file.data.length / 1024 / 1024).toFixed(1);
    const log: ImportLogEntry[] = [{ at: new Date().toISOString(), level: "info", message: `Uploaded by ${admin.email} (${mb} MB).` }];
    const [job] = await db
      .insert(importJobs)
      .values({ source: "pdf", sourceRef: file.name, fileKey, fileHash: hash, details, createdByUserId: admin.id, log })
      .returning();
    try {
      await queue.enqueueImport({ importJobId: job!.id });
    } catch (err) {
      app.log.error({ err }, "Could not queue PDF import");
      const error = "Couldn't reach the job queue (Redis). The PDF is saved; retry the import once the queue is running.";
      await db
        .update(importJobs)
        .set({ status: "failed", error, log: [...log, { at: new Date().toISOString(), level: "error", message: error }] })
        .where(eq(importJobs.id, job!.id));
      throw new HttpError(503, error);
    }
    return reply.code(201).send({ import: job });
  });

  /** The original PDF, for an admin to compare with the conversion. Readers never get it. */
  app.get("/books/:id/original", async (req, reply) => {
    const { id } = idParam.parse(req.params);
    const book = await db.query.books.findFirst({ where: eq(books.id, id), columns: { originalFileKey: true, slug: true } });
    if (!book?.originalFileKey?.endsWith(".pdf")) throw new HttpError(404, "This book has no original PDF.");
    const data = await storage.getPrivate(book.originalFileKey);
    return reply
      .type("application/pdf")
      .header("content-disposition", `inline; filename="${book.slug}.pdf"`)
      .header("cache-control", "private, max-age=300")
      .send(data);
  });

  // ─── Preview ──────────────────────────────────────────────────────────────

  async function bookFor(id: string) {
    const book = await db.query.books.findFirst({ where: eq(books.id, id) });
    if (!book) throw new HttpError(404, "Book not found.");
    return book;
  }

  async function listChapters(bookId: string) {
    return db
      .select({ id: chapters.id, number: chapters.number, title: chapters.title, wordCount: chapters.wordCount, textUrl: chapters.textUrl })
      .from(chapters)
      .where(eq(chapters.bookId, bookId))
      .orderBy(asc(chapters.number));
  }

  async function readHtml(textUrl: string) {
    const key = storage.keyFromUrl(textUrl);
    if (!key) throw new HttpError(500, "That chapter's text isn't in Folio's storage.");
    return { key, html: (await storage.getPublic(key)).toString("utf8") };
  }

  /** Why the chapters can't be restructured, or null if they can. */
  async function lockedReason(book: { id: string; publishedAt: Date | null }): Promise<string | null> {
    if (book.publishedAt) return "This book has been published, so readers' highlights and places depend on its chapters. Chapters can be renamed, not split, merged or removed.";
    const [made] = await db.execute<{ audio: boolean; ai: boolean }>(sql`
      select exists (select 1 from ${audioTracks} a join ${chapters} c on c.id = a.chapter_id where c.book_id = ${book.id}) as audio,
             exists (select 1 from ${summaries} where book_id = ${book.id}) or exists (select 1 from ${bookChunks} where book_id = ${book.id}) as ai`);
    if (made?.audio) return "This draft already has narration, which follows its chapters. Remove the narration before changing the chapters.";
    if (made?.ai) return "This draft already has summaries or a search index, which follow its chapters. Remove them before changing the chapters.";
    return null;
  }

  app.get("/books/:id/preview", async (req) => {
    const { id } = idParam.parse(req.params);
    const book = await bookFor(id);
    const [list, job] = await Promise.all([
      listChapters(id),
      db.query.importJobs.findFirst({ where: eq(importJobs.bookId, id), orderBy: desc(importJobs.createdAt), columns: { id: true, report: true, sourceRef: true, source: true } }),
    ]);
    return {
      book: {
        id: book.id,
        slug: book.slug,
        title: book.title,
        status: book.status,
        source: book.source,
        wordCount: book.wordCount,
        chapterCount: book.chapterCount,
        rightsCheck: book.rightsCheck,
        hasOriginalPdf: Boolean(book.originalFileKey?.endsWith(".pdf")),
      },
      import: job ?? null,
      locked: await lockedReason(book),
      chapters: list.map(({ textUrl: _t, ...c }) => c),
    };
  });

  app.get("/books/:id/chapters/:chapterId", async (req) => {
    const { id, chapterId } = chapterParam.parse(req.params);
    const ch = await db.query.chapters.findFirst({ where: and(eq(chapters.id, chapterId), eq(chapters.bookId, id)) });
    if (!ch) throw new HttpError(404, "Chapter not found.");
    const { html } = await readHtml(ch.textUrl);
    const blocks = chapterBlocks(html);
    return { chapter: { id: ch.id, number: ch.number, title: ch.title, wordCount: ch.wordCount }, blocks: blocks ?? [html], splittable: Boolean(blocks && blocks.length > 1) };
  });

  // ─── Edits ────────────────────────────────────────────────────────────────

  /** Writes a chapter's new text under a fresh key, so nothing cached can serve the old one. */
  async function writeHtml(bookId: string, number: number, html: string) {
    return storage.putPublic(`books/${bookId}/edits/${randomBytes(6).toString("hex")}/${String(number).padStart(3, "0")}.html`, html, "text/html; charset=utf-8");
  }

  async function refreshTotals(bookId: string) {
    const [t] = await db
      .select({ n: sql<number>`count(*)::int`, words: sql<number>`coalesce(sum(${chapters.wordCount}), 0)::int` })
      .from(chapters)
      .where(eq(chapters.bookId, bookId));
    await db
      .update(books)
      .set({ chapterCount: t!.n, wordCount: t!.words, readingMinutes: readingMinutes(t!.words) })
      .where(eq(books.id, bookId));
  }

  async function editable(id: string, chapterId: string) {
    const book = await bookFor(id);
    const ch = await db.query.chapters.findFirst({ where: and(eq(chapters.id, chapterId), eq(chapters.bookId, id)) });
    if (!ch) throw new HttpError(404, "Chapter not found.");
    return { book, ch };
  }

  async function requireUnlocked(book: { id: string; publishedAt: Date | null }) {
    const reason = await lockedReason(book);
    if (reason) throw new HttpError(409, reason);
  }

  app.patch("/books/:id/chapters/:chapterId", async (req) => {
    const { id, chapterId } = chapterParam.parse(req.params);
    const { title } = chapterTitleSchema.parse(req.body);
    const { book, ch } = await editable(id, chapterId);
    const patch: { title: string; textUrl?: string } = { title };
    // Before publication the heading inside the text follows the new title. After, the text stays as
    // it is: readers' highlights are placed by character, and a longer heading would move them.
    if (!book.publishedAt && title !== ch.title) {
      const { html } = await readHtml(ch.textUrl);
      const next = retitleHeading(html, ch.title, title);
      if (next !== null) patch.textUrl = await writeHtml(id, ch.number, next);
    }
    await db.update(chapters).set(patch).where(eq(chapters.id, chapterId));
    return { ok: true };
  });

  app.post("/books/:id/chapters/:chapterId/merge", async (req) => {
    const { id, chapterId } = chapterParam.parse(req.params);
    const { book, ch } = await editable(id, chapterId);
    await requireUnlocked(book);
    const prev = await db.query.chapters.findFirst({ where: and(eq(chapters.bookId, id), eq(chapters.number, ch.number - 1)) });
    if (!prev) throw new HttpError(400, "The first chapter has nothing before it to join.");
    const [a, b] = await Promise.all([readHtml(prev.textUrl), readHtml(ch.textUrl)]);
    const merged = mergeChapters(a.html, b.html, ch.title);
    const textUrl = await writeHtml(id, prev.number, merged);
    await db.transaction(async (tx) => {
      await tx.update(chapters).set({ textUrl, wordCount: wordsIn(merged) }).where(eq(chapters.id, prev.id));
      await tx.delete(chapters).where(eq(chapters.id, ch.id));
      await renumber(tx, id, ch.number, -1);
    });
    await refreshTotals(id);
    return { ok: true, chapterId: prev.id };
  });

  app.post("/books/:id/chapters/:chapterId/split", async (req) => {
    const { id, chapterId } = chapterParam.parse(req.params);
    const { at, title } = chapterSplitSchema.parse(req.body);
    const { book, ch } = await editable(id, chapterId);
    await requireUnlocked(book);
    const { html } = await readHtml(ch.textUrl);
    const parts = splitChapter(html, at, title);
    if (!parts) throw new HttpError(400, "A chapter can only be split between two of its paragraphs.");
    const [firstUrl, secondUrl] = await Promise.all([writeHtml(id, ch.number, parts.first), writeHtml(id, ch.number + 1, parts.second)]);
    let created = "";
    await db.transaction(async (tx) => {
      await renumber(tx, id, ch.number + 1, 1);
      await tx.update(chapters).set({ textUrl: firstUrl, wordCount: wordsIn(parts.first) }).where(eq(chapters.id, ch.id));
      const [row] = await tx
        .insert(chapters)
        .values({ bookId: id, number: ch.number + 1, title, textUrl: secondUrl, wordCount: wordsIn(parts.second) })
        .returning({ id: chapters.id });
      created = row!.id;
    });
    await refreshTotals(id);
    return { ok: true, chapterId: created };
  });

  app.delete("/books/:id/chapters/:chapterId", async (req) => {
    const { id, chapterId } = chapterParam.parse(req.params);
    const { book, ch } = await editable(id, chapterId);
    await requireUnlocked(book);
    const [left] = await db.select({ n: sql<number>`count(*)::int` }).from(chapters).where(eq(chapters.bookId, id));
    if ((left?.n ?? 0) <= 1) throw new HttpError(400, "A book needs at least one chapter.");
    await db.transaction(async (tx) => {
      await tx.delete(chapters).where(eq(chapters.id, ch.id));
      await renumber(tx, id, ch.number, -1);
    });
    await refreshTotals(id);
    return { ok: true };
  });
};

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Shifts the chapters numbered `from` and up by `by`. Numbers are unique per book, so they move out
 * of the way first and then into place.
 */
async function renumber(tx: Tx, bookId: string, from: number, by: number) {
  const moved = and(eq(chapters.bookId, bookId), gt(chapters.number, from - 1));
  await tx.update(chapters).set({ number: sql`${chapters.number} + 10000` }).where(moved);
  await tx
    .update(chapters)
    .set({ number: sql`${chapters.number} - 10000 + ${by}` })
    .where(and(eq(chapters.bookId, bookId), gt(chapters.number, 9999)));
}
