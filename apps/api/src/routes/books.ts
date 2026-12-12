import {
  and,
  asc,
  audioTracks,
  authors,
  books,
  chapters,
  desc,
  dictionaryEntries,
  eq,
  genres,
  inArray,
  reviews,
  sql,
  summaries,
  userBooks,
  users,
} from "@folio/db";
import { COLLECTIONS, collectionBySlug, dictionaryWordSchema, librarySearchSchema, PLAN_LIMITS, reviewSchema, VOICES } from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireUser } from "../app";
import { booksForRule, cardColumns, findBooks, genreIdBySlug, ratingCountSql, ratingSql, readersSql } from "../lib/catalog";
import type { DictionaryEntry } from "../lib/dictionary";

const limitQuery = z.object({ limit: z.coerce.number().int().min(1).max(60).default(12), page: z.coerce.number().int().min(1).max(500).default(1) });
const DICTIONARY_TTL_DAYS = 90;

/** The public library. Only published books are ever visible here. */
export const bookRoutes: FastifyPluginAsync = async (app) => {
  const { db, dictionary, storage } = app.deps;

  // ─── Browse ─────────────────────────────────────────────────────────────

  app.get("/genres", async () => {
    const rows = await db
      .select({
        id: genres.id,
        name: genres.name,
        slug: genres.slug,
        bookCount: sql<number>`count(${books.id})`.mapWith(Number),
      })
      .from(genres)
      .leftJoin(books, and(eq(books.status, "published"), sql`${books.genreIds} @> array[${genres.id}]::integer[]`))
      .groupBy(genres.id)
      .orderBy(asc(genres.name));
    return { genres: rows };
  });

  app.get("/genres/:slug", async (req) => {
    const { slug } = z.object({ slug: z.string().max(80) }).parse(req.params);
    const q = librarySearchSchema.parse(req.query);
    const genre = await genreIdBySlug(db, slug);
    if (!genre) throw new HttpError(404, "Genre not found.");
    return { genre, ...(await findBooks(db, { ...q, genreId: genre.id })) };
  });

  app.get("/books", async (req) => {
    const q = librarySearchSchema.parse(req.query);
    let genreId: number | null = null;
    if (q.genre) {
      const g = await genreIdBySlug(db, q.genre);
      if (!g) return { books: [], total: 0, page: q.page, pageSize: q.limit };
      genreId = g.id;
    }
    return findBooks(db, { ...q, genreId });
  });

  app.get("/books/trending", async (req) => {
    const { limit } = limitQuery.parse(req.query);
    return findBooks(db, { sort: "trending", limit });
  });

  app.get("/collections", async (req) => {
    const { limit } = limitQuery.parse(req.query);
    const out = [];
    for (const rule of COLLECTIONS) {
      const found = await booksForRule(db, rule, limit);
      if (found.total > 0) out.push({ slug: rule.slug, title: rule.title, blurb: rule.blurb, total: found.total, books: found.books });
    }
    return { collections: out };
  });

  app.get("/collections/:slug", async (req) => {
    const { slug } = z.object({ slug: z.string().max(80) }).parse(req.params);
    const { limit, page } = limitQuery.extend({ limit: z.coerce.number().int().min(1).max(60).default(24) }).parse(req.query);
    const rule = collectionBySlug(slug);
    if (!rule) throw new HttpError(404, "Collection not found.");
    return { collection: { slug: rule.slug, title: rule.title, blurb: rule.blurb }, ...(await booksForRule(db, rule, limit, page)) };
  });

  /** For signed-in readers: books in the genres they read, that aren't on their shelves yet. */
  app.get("/recommendations", async (req) => {
    const user = await requireUser(req);
    const { limit } = limitQuery.parse(req.query);
    const mine = await db
      .select({ id: books.id, genreIds: books.genreIds })
      .from(userBooks)
      .innerJoin(books, eq(books.id, userBooks.bookId))
      .where(eq(userBooks.userId, user.id));
    const weights = new Map<number, number>();
    for (const g of user.favouriteGenreIds) weights.set(g, (weights.get(g) ?? 0) + 2);
    for (const b of mine) for (const g of b.genreIds) weights.set(g, (weights.get(g) ?? 0) + 1);
    const exclude = mine.map((b) => b.id);
    const notMine = exclude.length ? sql`${books.id} not in (${sql.join(exclude.map((id) => sql`${id}`), sql`, `)})` : sql`true`;
    if (weights.size === 0) {
      const popular = await findBooks(db, { sort: "popular", limit: limit + exclude.length });
      return { basedOn: "popular", books: popular.books.filter((b) => !exclude.includes(b.id)).slice(0, limit) };
    }
    const ids = [...weights.keys()];
    // Score = sum of the reader's weights for the book's genres.
    const score = sql<number>`(${sql.join(
      ids.map((g) => sql`(case when ${books.genreIds} @> array[${g}]::integer[] then ${weights.get(g)!} else 0 end)`),
      sql` + `,
    )})`;
    const rows = await db
      .select(cardColumns)
      .from(books)
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(and(eq(books.status, "published"), notMine, sql`${books.genreIds} && array[${sql.join(ids.map((g) => sql`${g}`), sql`, `)}]::integer[]`))
      .orderBy(desc(score), desc(readersSql), asc(books.title))
      .limit(limit);
    return { basedOn: "genres", books: rows };
  });

  // ─── A book ─────────────────────────────────────────────────────────────

  app.get("/books/:slug", async (req) => {
    const { slug } = z.object({ slug: z.string().max(120) }).parse(req.params);
    const row = await db
      .select({ book: books, author: authors, readers: readersSql, rating: ratingSql, ratingCount: ratingCountSql })
      .from(books)
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(and(eq(books.slug, slug), eq(books.status, "published")))
      .limit(1);
    const found = row[0];
    if (!found) throw new HttpError(404, "Book not found.");
    const bookId = found.book.id;
    const [list, bookGenres, preview, state, myReview, narrated] = await Promise.all([
      db
        .select({ id: chapters.id, number: chapters.number, title: chapters.title, textUrl: chapters.textUrl, wordCount: chapters.wordCount })
        .from(chapters)
        .where(eq(chapters.bookId, bookId))
        .orderBy(asc(chapters.number)),
      found.book.genreIds.length
        ? db.select({ id: genres.id, name: genres.name, slug: genres.slug }).from(genres).where(inArray(genres.id, found.book.genreIds))
        : Promise.resolve([]),
      db.query.summaries.findFirst({
        where: and(eq(summaries.bookId, bookId), eq(summaries.length, "short"), eq(summaries.status, "published")),
        columns: { text: true },
      }),
      req.user ? db.query.userBooks.findFirst({ where: and(eq(userBooks.userId, req.user.id), eq(userBooks.bookId, bookId)) }) : null,
      req.user ? db.query.reviews.findFirst({ where: and(eq(reviews.userId, req.user.id), eq(reviews.bookId, bookId)) }) : null,
      db
        .selectDistinct({ voiceId: audioTracks.voiceId })
        .from(audioTracks)
        .innerJoin(chapters, eq(chapters.id, audioTracks.chapterId))
        .where(eq(chapters.bookId, bookId)),
    ]);
    const { originalFileKey: _private, rightsCheck: _check, rightsNotes: _notes, addedByUserId: addedById, ...book } = found.book;
    // "Added by": the uploader's name, and their profile link only if their profile is public.
    const adder = addedById
      ? await db.query.users.findFirst({ where: eq(users.id, addedById), columns: { name: true, username: true, isProfilePublic: true } })
      : null;
    return {
      book: {
        ...book,
        author: { id: found.author.id, name: found.author.name, slug: found.author.slug, birthYear: found.author.birthYear, deathYear: found.author.deathYear },
        genres: bookGenres,
        readers: found.readers,
        rating: found.rating,
        ratingCount: found.ratingCount,
        summaryPreview: preview?.text ?? null,
        narratedVoices: narrated.map((n) => n.voiceId),
        addedBy: adder ? { name: adder.name, username: adder.isProfilePublic ? adder.username : null } : null,
      },
      chapters: list,
      me: req.user ? { shelf: state ?? null, review: myReview ?? null } : null,
    };
  });

  app.get("/books/:slug/reviews", async (req) => {
    const { slug } = z.object({ slug: z.string().max(120) }).parse(req.params);
    const { limit, page } = limitQuery.extend({ limit: z.coerce.number().int().min(1).max(50).default(20) }).parse(req.query);
    const book = await db.query.books.findFirst({ where: and(eq(books.slug, slug), eq(books.status, "published")), columns: { id: true } });
    if (!book) throw new HttpError(404, "Book not found.");
    const rows = await db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        text: reviews.text,
        createdAt: reviews.createdAt,
        updatedAt: reviews.updatedAt,
        user: { name: users.name, username: users.username, avatarUrl: users.avatarUrl, isProfilePublic: users.isProfilePublic },
      })
      .from(reviews)
      .innerJoin(users, eq(users.id, reviews.userId))
      .where(eq(reviews.bookId, book.id))
      .orderBy(sql`${reviews.text} is null`, desc(reviews.updatedAt))
      .limit(limit)
      .offset((page - 1) * limit);
    // Only first names on reviews, unless the reader has a public profile.
    return {
      reviews: rows.map((r) => ({
        ...r,
        user: r.user.isProfilePublic
          ? { name: r.user.name, username: r.user.username, avatarUrl: r.user.avatarUrl }
          : { name: r.user.name.split(" ")[0] ?? "A reader", username: null, avatarUrl: null },
      })),
    };
  });

  async function publishedBook(id: string) {
    const book = await db.query.books.findFirst({ where: and(eq(books.id, id), eq(books.status, "published")), columns: { id: true } });
    if (!book) throw new HttpError(404, "Book not found.");
    return book;
  }

  app.put("/books/:id/review", async (req) => {
    const user = await requireUser(req);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const input = reviewSchema.parse(req.body);
    await publishedBook(id);
    const [review] = await db
      .insert(reviews)
      .values({ userId: user.id, bookId: id, rating: input.rating, text: input.text })
      .onConflictDoUpdate({ target: [reviews.userId, reviews.bookId], set: { rating: input.rating, text: input.text, updatedAt: new Date() } })
      .returning();
    return { review };
  });

  app.delete("/books/:id/review", async (req) => {
    const user = await requireUser(req);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    await db.delete(reviews).where(and(eq(reviews.userId, user.id), eq(reviews.bookId, id)));
    return { ok: true };
  });

  // ─── Listening ──────────────────────────────────────────────────────────

  /**
   * The generated audio a reader can play for a book, per voice and chapter. Premium voices are
   * listed for everyone but their files only go to Premium readers.
   */
  app.get("/books/:slug/listen", async (req) => {
    const user = await requireUser(req);
    const { slug } = z.object({ slug: z.string().max(120) }).parse(req.params);
    const book = await db.query.books.findFirst({ where: and(eq(books.slug, slug), eq(books.status, "published")), columns: { id: true } });
    if (!book) throw new HttpError(404, "Book not found.");
    const rows = await db
      .select({
        voiceId: audioTracks.voiceId,
        chapter: chapters.number,
        audioUrl: audioTracks.audioUrl,
        durationSec: audioTracks.durationSec,
        timestampsUrl: audioTracks.timestampsUrl,
      })
      .from(audioTracks)
      .innerJoin(chapters, eq(chapters.id, audioTracks.chapterId))
      .where(eq(chapters.bookId, book.id))
      .orderBy(asc(chapters.number));
    const premium = PLAN_LIMITS[user.plan].voices === "premium";
    const voices = VOICES.flatMap((v) => {
      const mine = rows.filter((r) => r.voiceId === v.id);
      if (mine.length === 0) return [];
      const locked = v.tier === "premium" && !premium;
      return [
        {
          id: v.id,
          label: v.label,
          gender: v.gender,
          accent: v.accent,
          tier: v.tier,
          locked,
          tracks: locked ? [] : mine.map(({ voiceId: _v, ...t }) => t),
          chapters: mine.length,
        },
      ];
    });
    return { voices };
  });

  /** One chapter's text, for the player to read on when it moves to the next chapter. */
  app.get("/books/:slug/chapters/:number", async (req, reply) => {
    const { slug, number } = z.object({ slug: z.string().max(120), number: z.coerce.number().int().min(1).max(5000) }).parse(req.params);
    const row = await db
      .select({ id: chapters.id, number: chapters.number, title: chapters.title, wordCount: chapters.wordCount, textUrl: chapters.textUrl })
      .from(chapters)
      .innerJoin(books, eq(books.id, chapters.bookId))
      .where(and(eq(books.slug, slug), eq(books.status, "published"), eq(chapters.number, number)))
      .limit(1);
    const ch = row[0];
    if (!ch) throw new HttpError(404, "Chapter not found.");
    const key = storage.keyFromUrl(ch.textUrl);
    const html = key ? (await storage.getPublic(key).catch(() => null))?.toString("utf8") : null;
    if (html === null || html === undefined) throw new HttpError(503, "This chapter's text couldn't be loaded. Try again in a moment.");
    reply.header("cache-control", "public, max-age=300");
    const { textUrl: _url, ...chapter } = ch;
    return { chapter, html };
  });

  // ─── Authors ────────────────────────────────────────────────────────────

  app.get("/authors/:slug", async (req) => {
    const { slug } = z.object({ slug: z.string().max(120) }).parse(req.params);
    const author = await db.query.authors.findFirst({ where: eq(authors.slug, slug) });
    if (!author) throw new HttpError(404, "Author not found.");
    const found = await findBooks(db, { authorId: author.id, sort: "popular", limit: 60 });
    if (found.total === 0) throw new HttpError(404, "Author not found.");
    const { deathYearSource: _src, ...pub } = author;
    return { author: pub, books: found.books };
  });

  // ─── Dictionary ─────────────────────────────────────────────────────────

  app.get("/dictionary/:word", { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req, reply) => {
    await requireUser(req);
    const parsed = dictionaryWordSchema.safeParse((req.params as { word?: string }).word ?? "");
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Look up one word at a time.");
    const word = parsed.data.replace(/’/g, "'");
    const cached = await db.query.dictionaryEntries.findFirst({ where: eq(dictionaryEntries.word, word) });
    const fresh = cached && Date.now() - cached.fetchedAt.getTime() < DICTIONARY_TTL_DAYS * 86_400_000;
    if (cached && fresh) {
      if (!cached.entry) throw new HttpError(404, `No dictionary entry for “${word}”.`);
      reply.header("cache-control", "private, max-age=86400");
      return { entry: cached.entry as unknown as DictionaryEntry };
    }
    let entry: DictionaryEntry | null;
    try {
      entry = await dictionary.lookup(word);
    } catch (err) {
      req.log.warn({ err }, "dictionary lookup failed");
      if (cached?.entry) return { entry: cached.entry as unknown as DictionaryEntry };
      throw new HttpError(503, "The dictionary isn't answering right now. Try again in a moment.");
    }
    await db
      .insert(dictionaryEntries)
      .values({ word, entry: entry as unknown as Record<string, unknown> | null, source: dictionary.name })
      .onConflictDoUpdate({ target: dictionaryEntries.word, set: { entry: entry as unknown as Record<string, unknown> | null, source: dictionary.name, fetchedAt: new Date() } });
    if (!entry) throw new HttpError(404, `No dictionary entry for “${word}”.`);
    reply.header("cache-control", "private, max-age=86400");
    return { entry };
  });
};
