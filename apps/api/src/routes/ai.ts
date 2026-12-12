import { ASK_SYSTEM, askAnswerSchema, askPrompt, EXPLAIN_SYSTEM, explainPrompt, AiError, type BookInfo } from "@folio/ai";
import {
  and,
  asc,
  askMessages,
  authors,
  bookChunks,
  bookInsights,
  books,
  chapters,
  cosineDistance,
  count,
  desc,
  eq,
  gte,
  inArray,
  lt,
  lte,
  ne,
  sql,
  summaries,
  userBooks,
} from "@folio/db";
import {
  ASK_PASSAGES,
  askSchema,
  explainSchema,
  PLAN_LIMITS,
  RECAP_AFTER_DAYS,
  RECAP_CHAPTERS,
  type AskSource,
  type CompanionEntry,
  type Takeaway,
} from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireUser } from "../app";
import { track, trackDaily } from "../lib/features";
import { loadChapterText } from "../lib/text";

const slugParam = z.object({ slug: z.string().max(120) });

/** Midnight in India: daily allowances reset then. */
const startOfDayIst = sql`date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'`;

/** Reader-facing AI: summaries, takeaways, characters and places, Ask the book, Explain, the recap. */
export const aiRoutes: FastifyPluginAsync = async (app) => {
  const { db, storage } = app.deps;

  async function publishedBook(slug: string) {
    const row = await db
      .select({ book: books, author: authors.name })
      .from(books)
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(and(eq(books.slug, slug), eq(books.status, "published")))
      .limit(1);
    if (!row[0]) throw new HttpError(404, "Book not found.");
    const { book, author } = row[0];
    const info: BookInfo = { title: book.title, author, translator: book.translatorName, year: book.publicationYear };
    return { book, info };
  }

  // ─── Summaries and takeaways ──────────────────────────────────────────

  app.get("/books/:slug/summaries", async (req) => {
    const { slug } = slugParam.parse(req.params);
    const { book } = await publishedBook(slug);
    const plan = req.user?.plan ?? "free";
    const allowed = new Set<string>(PLAN_LIMITS[plan].summaryLengths);
    const rows = await db
      .select({
        id: summaries.id,
        length: summaries.length,
        text: summaries.text,
        audioUrl: summaries.audioUrl,
        audioDurationSec: summaries.audioDurationSec,
        chapterNumber: chapters.number,
        chapterTitle: chapters.title,
      })
      .from(summaries)
      .leftJoin(chapters, eq(chapters.id, summaries.chapterId))
      .where(and(eq(summaries.bookId, book.id), eq(summaries.status, "published")))
      .orderBy(asc(chapters.number));
    const takeaways = await db.query.bookInsights.findFirst({
      where: and(eq(bookInsights.bookId, book.id), eq(bookInsights.kind, "takeaways"), eq(bookInsights.status, "published")),
    });
    const pick = (length: "short" | "long") => rows.find((r) => r.length === length);
    const short = pick("short");
    const long = pick("long");
    const chapterRows = rows.filter((r) => r.length === "chapter");
    const view = (r: (typeof rows)[number] | undefined) => (r ? { text: r.text, audioUrl: r.audioUrl, audioDurationSec: r.audioDurationSec } : null);
    if (req.user && rows.length) await trackDaily(db, "summary_view", req.user.id, book.id);
    return {
      plan,
      short: allowed.has("short") ? view(short) : null,
      long: long ? (allowed.has("long") ? view(long) : { locked: true as const }) : null,
      chapters: chapterRows.length
        ? allowed.has("chapter")
          ? chapterRows.map((r) => ({ number: r.chapterNumber, title: r.chapterTitle, text: r.text }))
          : { locked: true as const, count: chapterRows.length }
        : null,
      takeaways: (takeaways?.data as Takeaway[] | undefined) ?? null,
    };
  });

  // ─── Characters and places ────────────────────────────────────────────

  app.get("/books/:slug/companion", async (req) => {
    await requireUser(req);
    const { slug } = slugParam.parse(req.params);
    const { upTo } = z.object({ upTo: z.coerce.number().int().min(1).default(1) }).parse(req.query);
    const { book } = await publishedBook(slug);
    const row = await db.query.bookInsights.findFirst({
      where: and(eq(bookInsights.bookId, book.id), eq(bookInsights.kind, "companion"), eq(bookInsights.status, "published")),
    });
    if (!row) return { available: false, entries: [], hidden: 0 };
    const all = row.data as CompanionEntry[];
    const entries = all.filter((e) => e.chapter <= upTo);
    // Say how many are still to come, never who.
    return { available: true, entries, hidden: all.length - entries.length };
  });

  // ─── Ask the book ─────────────────────────────────────────────────────

  async function allowance(userId: string, plan: "free" | "premium") {
    const limit = PLAN_LIMITS[plan].askPerDay;
    if (limit === null) return { limit: null, used: 0, left: null };
    const [row] = await db.select({ n: count() }).from(askMessages).where(and(eq(askMessages.userId, userId), gte(askMessages.createdAt, startOfDayIst)));
    const used = row?.n ?? 0;
    return { limit, used, left: Math.max(0, limit - used) };
  }

  function spend(left: number | null) {
    if (left === 0) {
      throw new HttpError(429, `You've used today's ${PLAN_LIMITS.free.askPerDay} questions. They reset at midnight (India time). Premium has no daily limit.`);
    }
  }

  async function ready(bookId: string) {
    const [row] = await db.select({ n: count() }).from(bookChunks).where(eq(bookChunks.bookId, bookId));
    return (row?.n ?? 0) > 0;
  }

  app.get("/books/:slug/ask", async (req) => {
    const user = await requireUser(req);
    const { slug } = slugParam.parse(req.params);
    const { book } = await publishedBook(slug);
    const history = await db
      .select({ id: askMessages.id, kind: askMessages.kind, question: askMessages.question, answer: askMessages.answer, sources: askMessages.sources, upToChapter: askMessages.upToChapter, createdAt: askMessages.createdAt })
      .from(askMessages)
      .where(and(eq(askMessages.userId, user.id), eq(askMessages.bookId, book.id), ne(askMessages.question, "")))
      .orderBy(desc(askMessages.createdAt))
      .limit(30);
    return {
      configured: !!app.deps.llm && !!app.deps.embedder,
      ready: await ready(book.id),
      allowance: await allowance(user.id, user.plan),
      messages: history.reverse(),
    };
  });

  app.delete("/books/:slug/ask", async (req) => {
    const user = await requireUser(req);
    const { slug } = slugParam.parse(req.params);
    const { book } = await publishedBook(slug);
    // Clears the conversation; today's count stays, so clearing isn't a way round the limit.
    await db.update(askMessages).set({ question: "", answer: "", sources: [] }).where(and(eq(askMessages.userId, user.id), eq(askMessages.bookId, book.id)));
    await db.delete(askMessages).where(and(eq(askMessages.userId, user.id), eq(askMessages.bookId, book.id), lt(askMessages.createdAt, startOfDayIst)));
    return { ok: true };
  });

  function unavailable(): never {
    throw new HttpError(503, "Ask the book isn't switched on yet. An admin needs to add the Claude and embeddings keys.");
  }

  function aiFailed(err: unknown): never {
    if (err instanceof AiError) throw new HttpError(err.retryable ? 503 : 422, err.message);
    throw err;
  }

  app.post("/books/:slug/ask", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req) => {
    const user = await requireUser(req);
    const { slug } = slugParam.parse(req.params);
    const body = askSchema.parse(req.body);
    const { llm, embedder } = app.deps;
    if (!llm || !embedder) unavailable();
    const { book, info } = await publishedBook(slug);
    const { left } = await allowance(user.id, user.plan);
    spend(left);
    if (!(await ready(book.id))) throw new HttpError(409, "This book isn't ready for questions yet.");
    const list = await db.select({ id: chapters.id, number: chapters.number, title: chapters.title }).from(chapters).where(eq(chapters.bookId, book.id)).orderBy(asc(chapters.number));
    const upTo = list.find((c) => c.number === body.upToChapter) ?? list.filter((c) => c.number <= body.upToChapter).at(-1);
    if (!upTo) throw new HttpError(400, "That chapter isn't in this book.");

    try {
      // Only what the reader has reached: passages and summaries up to the end of their chapter.
      const { vectors } = await embedder.embed([body.question], "query");
      const distance = cosineDistance(bookChunks.embedding, vectors[0]!);
      const hits = await db
        .select({ chapter: bookChunks.chapterNumber, start: bookChunks.start, end: bookChunks.end, text: bookChunks.text })
        .from(bookChunks)
        .where(and(eq(bookChunks.bookId, book.id), lte(bookChunks.chapterNumber, upTo.number)))
        .orderBy(distance)
        .limit(ASK_PASSAGES);
      hits.sort((a, b) => a.chapter - b.chapter || a.start - b.start);
      const titleOf = (n: number) => list.find((c) => c.number === n)?.title ?? `Chapter ${n}`;
      const passages = hits.map((h, i) => ({ n: i + 1, chapter: h.chapter, title: titleOf(h.chapter), text: h.text }));
      const read = await db
        .select({ number: chapters.number, title: chapters.title, summary: summaries.text })
        .from(summaries)
        .innerJoin(chapters, eq(chapters.id, summaries.chapterId))
        .where(and(eq(summaries.bookId, book.id), eq(summaries.length, "chapter"), eq(summaries.status, "published"), lte(chapters.number, upTo.number)))
        .orderBy(asc(chapters.number));
      const earlier = await db
        .select({ question: askMessages.question, answer: askMessages.answer })
        .from(askMessages)
        .where(and(eq(askMessages.userId, user.id), eq(askMessages.bookId, book.id), eq(askMessages.kind, "ask"), lte(askMessages.upToChapter, upTo.number)))
        .orderBy(desc(askMessages.createdAt))
        .limit(3);
      const history = earlier
        .reverse()
        .filter((m) => m.question)
        .flatMap((m) => [
          { role: "user" as const, content: m.question },
          { role: "assistant" as const, content: m.answer },
        ]);
      const out = await llm.json({
        system: ASK_SYSTEM,
        prompt: askPrompt(info, upTo, read, passages, body.question),
        history,
        schema: askAnswerSchema,
        maxTokens: 4000,
        effort: "medium",
      });
      const sources: AskSource[] = [...new Set(out.data.sources)]
        .map((n) => hits[n - 1])
        .filter((h): h is (typeof hits)[number] => !!h)
        .map((h) => ({ chapter: h.chapter, chapterTitle: titleOf(h.chapter), start: h.start, end: h.end, excerpt: h.text.slice(0, 220) }));
      const [saved] = await db
        .insert(askMessages)
        .values({ userId: user.id, bookId: book.id, kind: "ask", question: body.question, answer: out.data.answer.trim(), sources, upToChapter: upTo.number })
        .returning();
      await track(db, "ask", user.id, book.id);
      return { message: saved, allowance: await allowance(user.id, user.plan) };
    } catch (err) {
      aiFailed(err);
    }
  });

  app.post("/books/:slug/explain", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req) => {
    const user = await requireUser(req);
    const { slug } = slugParam.parse(req.params);
    const body = explainSchema.parse(req.body);
    const { llm } = app.deps;
    if (!llm) unavailable();
    const { book, info } = await publishedBook(slug);
    const { left } = await allowance(user.id, user.plan);
    spend(left);
    const ch = await db.query.chapters.findFirst({ where: and(eq(chapters.bookId, book.id), eq(chapters.number, body.chapter)) });
    if (!ch) throw new HttpError(400, "That chapter isn't in this book.");
    const { text } = await loadChapterText(storage, ch.textUrl);
    const squash = (s: string) => s.replace(/\s+/g, " ").trim();
    // Context comes from the book itself, and only when the offsets really point at the selection.
    const matches = squash(text.slice(body.start, body.end)) === squash(body.text);
    const before = matches ? text.slice(Math.max(0, body.start - 1500), body.start) : "";
    const after = matches ? text.slice(body.end, body.end + 600) : "";
    try {
      const out = await llm.text({ system: EXPLAIN_SYSTEM, prompt: explainPrompt(info, ch, before, body.text, after), maxTokens: 2000, effort: "low" });
      const [saved] = await db
        .insert(askMessages)
        .values({ userId: user.id, bookId: book.id, kind: "explain", question: body.text, answer: out.text, sources: [], upToChapter: ch.number })
        .returning();
      await track(db, "explain", user.id, book.id);
      return { message: saved, allowance: await allowance(user.id, user.plan) };
    } catch (err) {
      aiFailed(err);
    }
  });

  // ─── Previously in this book ──────────────────────────────────────────

  app.get("/books/:slug/recap", async (req) => {
    const user = await requireUser(req);
    const { slug } = slugParam.parse(req.params);
    const { book } = await publishedBook(slug);
    const state = await db.query.userBooks.findFirst({ where: and(eq(userBooks.userId, user.id), eq(userBooks.bookId, book.id)) });
    if (!state?.lastChapter || state.shelf === "finished") return { show: false };
    const days = Math.floor((Date.now() - state.updatedAt.getTime()) / 86_400_000);
    if (days < RECAP_AFTER_DAYS) return { show: false };
    // Chapters before the one they stopped in: summarising that one would give away its end.
    const last = state.lastChapter;
    const numbers = Array.from({ length: RECAP_CHAPTERS }, (_, i) => last - RECAP_CHAPTERS + i).filter((n) => n >= 1);
    if (!numbers.length) return { show: false };
    const rows = await db
      .select({ number: chapters.number, title: chapters.title, summary: summaries.text })
      .from(summaries)
      .innerJoin(chapters, eq(chapters.id, summaries.chapterId))
      .where(and(eq(summaries.bookId, book.id), eq(summaries.length, "chapter"), eq(summaries.status, "published"), inArray(chapters.number, numbers)))
      .orderBy(asc(chapters.number));
    if (!rows.length) return { show: false };
    return { show: true, days, lastChapter: last, chapters: rows };
  });
};
