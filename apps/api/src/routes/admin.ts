import {
  and,
  asc,
  authors,
  books,
  chapters,
  count,
  desc,
  eq,
  ilike,
  importJobs,
  or,
  refreshBookRights,
  users,
  type ImportLogEntry,
} from "@folio/db";
import { announceSubmission, bookSubmissions } from "@folio/db";
import { authorUpdateSchema, BOOK_STATUSES, bookUpdateSchema, importRequestSchema } from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { IMAGE_TYPES as COVER_TYPES, looksLikeImage } from "../lib/images";
import { HttpError, requireAdmin } from "../app";


const idParam = z.object({ id: z.uuid() });

export const adminRoutes: FastifyPluginAsync = async (app) => {
  const { db, storage, queue, mailer, env } = app.deps;

  app.addHook("onRequest", async (req) => {
    await requireAdmin(req);
  });

  // ─── Overview ─────────────────────────────────────────────────────────────

  app.get("/overview", async () => {
    const [byStatus, jobs, userCount] = await Promise.all([
      db.select({ status: books.status, n: count() }).from(books).groupBy(books.status),
      db.select({ status: importJobs.status, n: count() }).from(importJobs).groupBy(importJobs.status),
      db.select({ n: count() }).from(users),
    ]);
    return {
      books: Object.fromEntries(byStatus.map((r) => [r.status, r.n])),
      imports: Object.fromEntries(jobs.map((r) => [r.status, r.n])),
      users: userCount[0]?.n ?? 0,
    };
  });

  // ─── Books ────────────────────────────────────────────────────────────────

  app.get("/books", async (req) => {
    const q = z
      .object({
        status: z.enum(BOOK_STATUSES).optional(),
        q: z.string().trim().max(100).optional(),
        page: z.coerce.number().int().min(1).default(1),
      })
      .parse(req.query);
    const where = and(
      q.status ? eq(books.status, q.status) : undefined,
      q.q ? or(ilike(books.title, `%${q.q}%`), ilike(authors.name, `%${q.q}%`)) : undefined,
    );
    const pageSize = 50;
    const [rows, total] = await Promise.all([
      db
        .select({
          id: books.id,
          slug: books.slug,
          title: books.title,
          author: authors.name,
          status: books.status,
          source: books.source,
          license: books.license,
          chapterCount: books.chapterCount,
          readingMinutes: books.readingMinutes,
          coverUrl: books.coverUrl,
          publishable: books.rightsCheck,
          updatedAt: books.updatedAt,
        })
        .from(books)
        .innerJoin(authors, eq(authors.id, books.authorId))
        .where(where)
        .orderBy(desc(books.updatedAt))
        .limit(pageSize)
        .offset((q.page - 1) * pageSize),
      db.select({ n: count() }).from(books).innerJoin(authors, eq(authors.id, books.authorId)).where(where),
    ]);
    return {
      books: rows.map(({ publishable, ...r }) => ({ ...r, publishable: publishable?.publishable ?? false })),
      total: total[0]?.n ?? 0,
      page: q.page,
      pageSize,
    };
  });

  async function loadBook(id: string) {
    const row = await db
      .select({ book: books, author: authors })
      .from(books)
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(eq(books.id, id))
      .limit(1);
    if (!row[0]) throw new HttpError(404, "Book not found.");
    const list = await db
      .select({ id: chapters.id, number: chapters.number, title: chapters.title, wordCount: chapters.wordCount, textUrl: chapters.textUrl })
      .from(chapters)
      .where(eq(chapters.bookId, id))
      .orderBy(asc(chapters.number));
    return { ...row[0], chapters: list };
  }

  app.get("/books/:id", async (req) => loadBook(idParam.parse(req.params).id));

  app.patch("/books/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    const patch = bookUpdateSchema.parse(req.body);
    const updated = await db.update(books).set(patch).where(eq(books.id, id)).returning({ id: books.id });
    if (!updated.length) throw new HttpError(404, "Book not found.");
    await refreshBookRights(db, id);
    return loadBook(id);
  });

  app.patch("/authors/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    const patch = authorUpdateSchema.parse(req.body);
    const updated = await db
      .update(authors)
      .set({ ...patch, ...(patch.deathYear !== undefined ? { deathYearSource: "admin" } : {}) })
      .where(eq(authors.id, id))
      .returning();
    if (!updated.length) throw new HttpError(404, "Author not found.");
    // The author's death year decides the India check for every one of their books.
    const theirs = await db.select({ id: books.id }).from(books).where(eq(books.authorId, id));
    for (const b of theirs) await refreshBookRights(db, b.id);
    return { author: updated[0] };
  });

  app.post("/books/:id/publish", async (req) => {
    const { id } = idParam.parse(req.params);
    const check = await refreshBookRights(db, id);
    if (!check) throw new HttpError(404, "Book not found.");
    if (!check.publishable) throw new HttpError(422, `This book can't be published yet. ${check.summary}`);
    const { book } = await loadBook(id);
    if (book.chapterCount === 0) throw new HttpError(422, "This book has no chapters. Re-run its import.");
    if (book.status === "taken_down") throw new HttpError(422, "This book was taken down. Resolve the report before publishing it again.");
    await db.update(books).set({ status: "published", publishedAt: book.publishedAt ?? new Date() }).where(eq(books.id, id));
    // First time out: tell readers who asked for new book alerts.
    if (!book.publishedAt) await queue.enqueueHabit({ kind: "new_book", bookId: id }).catch((err) => req.log.warn({ err }, "Couldn't queue new book alerts"));
    // A submitted book that waited as a draft: tell the uploader it's live.
    if (!book.publishedAt && book.addedByUserId) {
      const sub = await db.query.bookSubmissions.findFirst({ where: eq(bookSubmissions.bookId, id), columns: { id: true } });
      if (sub) {
        await db.update(bookSubmissions).set({ importError: null }).where(eq(bookSubmissions.id, sub.id));
        await announceSubmission(db, mailer, env.WEB_URL, sub.id, "live").catch((err) => req.log.warn({ err }, "Couldn't tell the uploader"));
      }
    }
    return loadBook(id);
  });

  app.post("/books/:id/unpublish", async (req) => {
    const { id } = idParam.parse(req.params);
    await db.update(books).set({ status: "unpublished" }).where(eq(books.id, id));
    return loadBook(id);
  });

  /** Takedown: removes the book from the library at once and records why. */
  app.post("/books/:id/takedown", async (req) => {
    const { id } = idParam.parse(req.params);
    const { reason } = z.object({ reason: z.string().trim().min(3).max(2000) }).parse(req.body);
    const { book } = await loadBook(id);
    const note = `[${new Date().toISOString().slice(0, 10)}] Taken down: ${reason}`;
    await db
      .update(books)
      .set({ status: "taken_down", rightsNotes: book.rightsNotes ? `${book.rightsNotes}\n${note}` : note })
      .where(eq(books.id, id));
    return loadBook(id);
  });

  app.post("/books/:id/cover", async (req) => {
    const { id } = idParam.parse(req.params);
    await loadBook(id);
    const file = await req.file();
    if (!file) throw new HttpError(400, "Choose an image to upload.");
    const ext = COVER_TYPES[file.mimetype];
    if (!ext) throw new HttpError(400, "Use a JPEG, PNG or WebP image.");
    const body = await file.toBuffer();
    if (file.file.truncated) throw new HttpError(400, "The image must be 5 MB or smaller.");
    if (!looksLikeImage(body, ext)) throw new HttpError(400, "That file is not a valid image.");
    const key = `books/${id}/covers/${randomBytes(6).toString("hex")}.${ext}`;
    const coverUrl = await storage.putPublic(key, body, file.mimetype);
    await db.update(books).set({ coverUrl }).where(eq(books.id, id));
    return loadBook(id);
  });

  // ─── Imports ──────────────────────────────────────────────────────────────

  /** Hands a job to the worker. If the queue is down, the job is marked failed (so it can be retried) instead of sitting in "queued" forever. */
  async function enqueueOrFail(id: string, log: ImportLogEntry[]) {
    try {
      await queue.enqueueImport({ importJobId: id });
    } catch (err) {
      app.log.error({ err }, "Could not queue import");
      const error = "Couldn't reach the job queue (Redis). Check it is running, then retry.";
      await db
        .update(importJobs)
        .set({ status: "failed", error, log: [...log, { at: new Date().toISOString(), level: "error", message: error }] })
        .where(eq(importJobs.id, id));
      throw new HttpError(503, error);
    }
  }

  app.get("/imports", async () => {
    const rows = await db
      .select({
        id: importJobs.id,
        source: importJobs.source,
        sourceRef: importJobs.sourceRef,
        status: importJobs.status,
        error: importJobs.error,
        bookId: importJobs.bookId,
        bookTitle: books.title,
        createdAt: importJobs.createdAt,
        updatedAt: importJobs.updatedAt,
      })
      .from(importJobs)
      .leftJoin(books, eq(books.id, importJobs.bookId))
      .orderBy(desc(importJobs.createdAt))
      .limit(100);
    return { imports: rows };
  });

  app.get("/imports/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    const job = await db.query.importJobs.findFirst({ where: eq(importJobs.id, id) });
    if (!job) throw new HttpError(404, "Import not found.");
    return { import: job };
  });

  app.post("/imports", async (req, reply) => {
    const admin = await requireAdmin(req);
    const input = importRequestSchema.parse(req.body);
    const sourceRef = input.source === "gutenberg" ? String(input.id) : input.url.replace(/\/+$/, "");
    const sourceId = input.source === "gutenberg" ? sourceRef : new URL(sourceRef).pathname.replace(/^\/ebooks\//, "");
    const existing = await db.query.books.findFirst({ where: and(eq(books.source, input.source), eq(books.sourceId, sourceId)) });
    if (existing) {
      throw new HttpError(409, `This book is already in the library as “${existing.title}”.`, { bookId: existing.id });
    }
    const running = await db.query.importJobs.findFirst({
      where: and(
        eq(importJobs.source, input.source),
        eq(importJobs.sourceRef, sourceRef),
        or(eq(importJobs.status, "queued"), eq(importJobs.status, "running")),
      ),
    });
    if (running) return reply.code(200).send({ import: running });
    const log: ImportLogEntry[] = [{ at: new Date().toISOString(), level: "info", message: `Queued by ${admin.email}.` }];
    const [job] = await db
      .insert(importJobs)
      .values({ source: input.source, sourceRef, createdByUserId: admin.id, log })
      .returning();
    await enqueueOrFail(job!.id, log);
    return reply.code(201).send({ import: job });
  });

  app.post("/imports/:id/retry", async (req) => {
    const { id } = idParam.parse(req.params);
    const job = await db.query.importJobs.findFirst({ where: eq(importJobs.id, id) });
    if (!job) throw new HttpError(404, "Import not found.");
    if (job.status !== "failed") throw new HttpError(409, "Only failed imports can be retried.");
    const [updated] = await db
      .update(importJobs)
      .set({
        status: "queued",
        error: null,
        log: [...job.log, { at: new Date().toISOString(), level: "info", message: "Retry queued." }],
      })
      .where(eq(importJobs.id, id))
      .returning();
    await enqueueOrFail(id, updated!.log);
    return { import: updated };
  });
};
