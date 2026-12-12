import { and, asc, authors, awardBadges, bookmarks, books, chapters, desc, eq, highlights, inArray, sql, userBooks, users } from "@folio/db";
import {
  audioSettingsSchema,
  bookmarkSchema,
  downloadSettingsSchema,
  highlightSchema,
  highlightUpdateSchema,
  localDate,
  notificationSettingsSchema,
  progressSchema,
  readerSettingsSchema,
  SHELVES,
  shelfSchema,
} from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireUser } from "../app";
import { cardColumns } from "../lib/catalog";

const idParam = z.object({ id: z.uuid() });
const bookIdParam = z.object({ bookId: z.uuid() });

/** A signed-in reader's own things: shelves, progress, highlights, bookmarks and settings. */
export const meRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;

  app.addHook("preHandler", async (req) => {
    await requireUser(req);
  });

  async function publishedBook(bookId: string) {
    const book = await db.query.books.findFirst({
      where: and(eq(books.id, bookId), eq(books.status, "published")),
      columns: { id: true, chapterCount: true },
    });
    if (!book) throw new HttpError(404, "Book not found.");
    return book;
  }

  async function chapterOf(bookId: string, chapterId: string) {
    const ch = await db.query.chapters.findFirst({ where: and(eq(chapters.id, chapterId), eq(chapters.bookId, bookId)), columns: { id: true } });
    if (!ch) throw new HttpError(400, "That chapter isn't part of this book.");
  }

  // ─── Shelves ────────────────────────────────────────────────────────────

  const shelfRow = {
    ...cardColumns,
    shelf: userBooks.shelf,
    progressPercent: userBooks.progressPercent,
    lastChapter: userBooks.lastChapter,
    lastMode: userBooks.lastMode,
    shelvedAt: userBooks.updatedAt,
  };

  app.get("/books", async (req) => {
    const { shelf } = z.object({ shelf: z.enum(SHELVES).optional() }).parse(req.query);
    const rows = await db
      .select(shelfRow)
      .from(userBooks)
      .innerJoin(books, eq(books.id, userBooks.bookId))
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(and(eq(userBooks.userId, req.user!.id), eq(books.status, "published"), shelf ? eq(userBooks.shelf, shelf) : undefined))
      .orderBy(desc(userBooks.updatedAt));
    const counts = await db
      .select({ shelf: userBooks.shelf, n: sql<number>`count(*)`.mapWith(Number) })
      .from(userBooks)
      .innerJoin(books, eq(books.id, userBooks.bookId))
      .where(and(eq(userBooks.userId, req.user!.id), eq(books.status, "published")))
      .groupBy(userBooks.shelf);
    return { books: rows, counts: Object.fromEntries(SHELVES.map((s) => [s, counts.find((c) => c.shelf === s)?.n ?? 0])) };
  });

  /** The book to pick up again: the most recently touched one on "Currently reading". */
  app.get("/continue", async (req) => {
    const rows = await db
      .select(shelfRow)
      .from(userBooks)
      .innerJoin(books, eq(books.id, userBooks.bookId))
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(and(eq(userBooks.userId, req.user!.id), eq(userBooks.shelf, "reading"), eq(books.status, "published")))
      .orderBy(desc(userBooks.updatedAt))
      .limit(6);
    return { books: rows };
  });

  app.put("/books/:bookId", async (req) => {
    const { bookId } = bookIdParam.parse(req.params);
    const { shelf } = shelfSchema.parse(req.body);
    await publishedBook(bookId);
    // finishedAt is when the book counts towards a yearly goal; leaving "finished" clears it.
    const extra = shelf === "finished" ? { progressPercent: 100, finishedAt: new Date() } : { finishedAt: null };
    const [row] = await db
      .insert(userBooks)
      .values({ userId: req.user!.id, bookId, shelf, ...extra })
      .onConflictDoUpdate({
        target: [userBooks.userId, userBooks.bookId],
        // Re-marking a finished book as finished keeps the date it was first finished.
        set: { shelf, updatedAt: new Date(), ...extra, ...(shelf === "finished" ? { finishedAt: sql`coalesce(${userBooks.finishedAt}, now())` } : {}) },
      })
      .returning();
    const newBadges = shelf === "finished" ? await awardBadges(db, req.user!.id, localDate(new Date(), req.user!.timezone).slice(0, 4), req.user!.timezone) : [];
    return { shelf: row, newBadges };
  });

  app.delete("/books/:bookId", async (req) => {
    const { bookId } = bookIdParam.parse(req.params);
    await db.delete(userBooks).where(and(eq(userBooks.userId, req.user!.id), eq(userBooks.bookId, bookId)));
    return { ok: true };
  });

  // ─── Progress ───────────────────────────────────────────────────────────

  app.put("/progress", async (req) => {
    const input = progressSchema.parse(req.body);
    const book = await publishedBook(input.bookId);
    if (input.chapter > Math.max(book.chapterCount, 1)) throw new HttpError(400, "That chapter isn't part of this book.");
    // Opening a book you only wanted to read moves it to "Currently reading". Finished books stay finished.
    const [row] = await db
      .insert(userBooks)
      .values({
        userId: req.user!.id,
        bookId: input.bookId,
        shelf: "reading",
        progressPercent: input.percent,
        lastChapter: input.chapter,
        lastPosition: input.position,
        lastMode: input.mode,
      })
      .onConflictDoUpdate({
        target: [userBooks.userId, userBooks.bookId],
        set: {
          shelf: sql`case when ${userBooks.shelf} in ('want', 'abandoned') then 'reading'::shelf else ${userBooks.shelf} end`,
          progressPercent: input.percent,
          lastChapter: input.chapter,
          lastPosition: input.position,
          lastMode: input.mode,
          updatedAt: new Date(),
        },
      })
      .returning();
    return { progress: row };
  });

  /** Everything the reader needs to reopen a book where you left it. */
  app.get("/books/:bookId/state", async (req) => {
    const { bookId } = bookIdParam.parse(req.params);
    const [shelf, hl, bm] = await Promise.all([
      db.query.userBooks.findFirst({ where: and(eq(userBooks.userId, req.user!.id), eq(userBooks.bookId, bookId)) }),
      db.query.highlights.findMany({ where: and(eq(highlights.userId, req.user!.id), eq(highlights.bookId, bookId)), orderBy: asc(highlights.start) }),
      db.query.bookmarks.findMany({ where: and(eq(bookmarks.userId, req.user!.id), eq(bookmarks.bookId, bookId)), orderBy: asc(bookmarks.position) }),
    ]);
    return { shelf: shelf ?? null, highlights: hl, bookmarks: bm };
  });

  // ─── Highlights and notes ───────────────────────────────────────────────

  const withBook = {
    bookSlug: books.slug,
    bookTitle: books.title,
    coverUrl: books.coverUrl,
    author: authors.name,
    chapterNumber: chapters.number,
    chapterTitle: chapters.title,
  };

  app.get("/highlights", async (req) => {
    const { bookId, q } = z.object({ bookId: z.uuid().optional(), q: z.string().trim().max(100).optional() }).parse(req.query);
    const like = q ? `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
    const rows = await db
      .select({ highlight: highlights, ...withBook })
      .from(highlights)
      .innerJoin(books, eq(books.id, highlights.bookId))
      .innerJoin(authors, eq(authors.id, books.authorId))
      .innerJoin(chapters, eq(chapters.id, highlights.chapterId))
      .where(
        and(
          eq(highlights.userId, req.user!.id),
          bookId ? eq(highlights.bookId, bookId) : undefined,
          like ? sql`(${highlights.quote} ilike ${like} or ${highlights.note} ilike ${like})` : undefined,
        ),
      )
      .orderBy(desc(highlights.createdAt))
      .limit(500);
    return { highlights: rows.map(({ highlight, ...rest }) => ({ ...highlight, ...rest })) };
  });

  app.post("/highlights", async (req, reply) => {
    const input = highlightSchema.parse(req.body);
    await publishedBook(input.bookId);
    await chapterOf(input.bookId, input.chapterId);
    const [row] = await db
      .insert(highlights)
      .values({ ...input, userId: req.user!.id })
      .returning();
    await awardBadges(db, req.user!.id, localDate(new Date(), req.user!.timezone).slice(0, 4), req.user!.timezone);
    return reply.code(201).send({ highlight: row });
  });

  app.patch("/highlights/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    const input = highlightUpdateSchema.parse(req.body);
    const [row] = await db
      .update(highlights)
      .set(input)
      .where(and(eq(highlights.id, id), eq(highlights.userId, req.user!.id)))
      .returning();
    if (!row) throw new HttpError(404, "Highlight not found.");
    return { highlight: row };
  });

  app.delete("/highlights/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    await db.delete(highlights).where(and(eq(highlights.id, id), eq(highlights.userId, req.user!.id)));
    return { ok: true };
  });

  // ─── Bookmarks ──────────────────────────────────────────────────────────

  app.get("/bookmarks", async (req) => {
    const { bookId } = z.object({ bookId: z.uuid().optional() }).parse(req.query);
    const rows = await db
      .select({ bookmark: bookmarks, ...withBook })
      .from(bookmarks)
      .innerJoin(books, eq(books.id, bookmarks.bookId))
      .innerJoin(authors, eq(authors.id, books.authorId))
      .innerJoin(chapters, eq(chapters.id, bookmarks.chapterId))
      .where(and(eq(bookmarks.userId, req.user!.id), bookId ? eq(bookmarks.bookId, bookId) : undefined))
      .orderBy(desc(bookmarks.createdAt))
      .limit(500);
    return { bookmarks: rows.map(({ bookmark, ...rest }) => ({ ...bookmark, ...rest })) };
  });

  app.post("/bookmarks", async (req, reply) => {
    const input = bookmarkSchema.parse(req.body);
    await publishedBook(input.bookId);
    await chapterOf(input.bookId, input.chapterId);
    const [row] = await db
      .insert(bookmarks)
      .values({ ...input, userId: req.user!.id })
      .returning();
    return reply.code(201).send({ bookmark: row });
  });

  app.delete("/bookmarks/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    await db.delete(bookmarks).where(and(eq(bookmarks.id, id), eq(bookmarks.userId, req.user!.id)));
    return { ok: true };
  });

  // ─── Settings ───────────────────────────────────────────────────────────

  app.get("/preferences", async (req) => {
    const prefs = req.user!.preferences ?? {};
    return {
      reader: readerSettingsSchema.parse(prefs.reader ?? {}),
      audio: audioSettingsSchema.parse(prefs.audio ?? {}),
      notifications: notificationSettingsSchema.parse(prefs.notifications ?? {}),
      downloads: downloadSettingsSchema.parse(prefs.downloads ?? {}),
      onboarded: prefs.onboarded === true,
      timezone: req.user!.timezone,
      dailyGoalMinutes: req.user!.dailyGoalMinutes,
      preferences: prefs,
    };
  });

  app.put("/preferences/reader", async (req) => {
    const reader = readerSettingsSchema.parse(req.body);
    await db
      .update(users)
      .set({ preferences: sql`${users.preferences} || ${JSON.stringify({ reader })}::jsonb`, updatedAt: new Date() })
      .where(eq(users.id, req.user!.id));
    return { reader };
  });

  app.put("/preferences/audio", async (req) => {
    const audio = audioSettingsSchema.parse(req.body);
    await db
      .update(users)
      .set({ preferences: sql`${users.preferences} || ${JSON.stringify({ audio })}::jsonb`, updatedAt: new Date() })
      .where(eq(users.id, req.user!.id));
    return { audio };
  });

  /** For the notes page: the books you have highlights or bookmarks in. */
  app.get("/annotated-books", async (req) => {
    const ids = await db.execute<{ book_id: string; n: number }>(sql`
      select book_id, count(*)::int as n from (
        select book_id from highlights where user_id = ${req.user!.id}
        union all select book_id from bookmarks where user_id = ${req.user!.id}
      ) x group by book_id`);
    const list = [...ids];
    if (list.length === 0) return { books: [] };
    const rows = await db
      .select({ id: books.id, slug: books.slug, title: books.title, author: authors.name, coverUrl: books.coverUrl })
      .from(books)
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(inArray(books.id, list.map((r) => r.book_id)));
    return { books: rows.map((b) => ({ ...b, count: list.find((r) => r.book_id === b.id)?.n ?? 0 })).sort((a, b) => b.count - a.count) };
  });
};
