import { copiedRuns, withBreaks } from "@folio/ai";
import {
  aiJobs,
  and,
  asc,
  bookChunks,
  bookInsights,
  books,
  chapters,
  count,
  desc,
  eq,
  inArray,
  ne,
  summaries,
  type ImportLogEntry,
} from "@folio/db";
import { aiJobRequestSchema, COPY_RUN_WORDS, insightDataSchema, insightEditSchema, summaryEditSchema, voiceById, type InsightKind } from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireAdmin } from "../app";
import { loadChapterText } from "../lib/text";

const idParam = z.object({ id: z.uuid() });
const REVIEWABLE = ["draft", "in_review"] as const;

/** Admin: run AI jobs for a book and review what they wrote before readers see it. Registered under /admin. */
export const adminAiRoutes: FastifyPluginAsync = async (app) => {
  const { db, queue, storage } = app.deps;

  app.addHook("onRequest", async (req) => {
    await requireAdmin(req);
  });

  async function enqueueOrFail(id: string, log: ImportLogEntry[]) {
    try {
      await queue.enqueueAi({ aiJobId: id });
    } catch (err) {
      app.log.error({ err }, "Could not queue AI job");
      const error = "Couldn't reach the job queue (Redis). Check it is running, then retry.";
      await db
        .update(aiJobs)
        .set({ status: "failed", error, log: [...log, { at: new Date().toISOString(), level: "error", message: error }] })
        .where(eq(aiJobs.id, id));
      throw new HttpError(503, error);
    }
  }

  /** The book's AI state: every summary and list, the index, and recent jobs. */
  app.get("/books/:id/ai", async (req) => {
    const { id } = idParam.parse(req.params);
    const [sums, insights, chunks, jobs] = await Promise.all([
      db
        .select({
          id: summaries.id,
          length: summaries.length,
          status: summaries.status,
          words: summaries.text,
          copiedRuns: summaries.copiedRuns,
          audioUrl: summaries.audioUrl,
          chapterNumber: chapters.number,
          chapterTitle: chapters.title,
          updatedAt: summaries.updatedAt,
        })
        .from(summaries)
        .leftJoin(chapters, eq(chapters.id, summaries.chapterId))
        .where(eq(summaries.bookId, id))
        .orderBy(asc(summaries.length), asc(chapters.number), desc(summaries.updatedAt)),
      db.select().from(bookInsights).where(eq(bookInsights.bookId, id)).orderBy(desc(bookInsights.updatedAt)),
      db.select({ n: count(), model: bookChunks.model }).from(bookChunks).where(eq(bookChunks.bookId, id)).groupBy(bookChunks.model),
      db.select().from(aiJobs).where(eq(aiJobs.bookId, id)).orderBy(desc(aiJobs.createdAt)).limit(20),
    ]);
    return {
      summaries: sums.map(({ words, ...s }) => ({ ...s, words: words.split(/\s+/).filter(Boolean).length, copied: s.copiedRuns.length })),
      insights: insights.map((i) => ({ id: i.id, kind: i.kind, status: i.status, items: i.data.length, copied: i.copiedRuns.length, updatedAt: i.updatedAt })),
      index: { passages: chunks.reduce((n, c) => n + c.n, 0), models: chunks.map((c) => c.model) },
      jobs,
    };
  });

  app.post("/books/:id/ai", async (req, reply) => {
    const admin = await requireAdmin(req);
    const { id } = idParam.parse(req.params);
    const body = aiJobRequestSchema.parse(req.body);
    const book = await db.query.books.findFirst({ where: eq(books.id, id) });
    if (!book) throw new HttpError(404, "Book not found.");
    if (book.status === "taken_down") throw new HttpError(422, "This book was taken down.");
    if (body.kind === "summary_audio") {
      if (!book.rightsCheck?.publishable) throw new HttpError(422, "Spoken summaries count as audio of the book: generate them only once the book passes its rights check.");
      if (!voiceById(body.voiceId)) throw new HttpError(400, "Choose one of Folio's voices.");
      const s = await db.query.summaries.findFirst({ where: and(eq(summaries.id, body.summaryId), eq(summaries.bookId, id)) });
      if (!s) throw new HttpError(404, "Summary not found.");
      if (s.status !== "published") throw new HttpError(422, "Publish the summary first, so the audio matches what readers see.");
    }
    const running = await db.query.aiJobs.findFirst({
      where: and(eq(aiJobs.bookId, id), eq(aiJobs.kind, body.kind), inArray(aiJobs.status, ["queued", "running"])),
    });
    if (running) return reply.code(200).send({ job: running });
    const { kind, ...params } = body;
    const log: ImportLogEntry[] = [{ at: new Date().toISOString(), level: "info", message: `Queued by ${admin.email}.` }];
    const [job] = await db.insert(aiJobs).values({ bookId: id, kind, params, createdByUserId: admin.id, log }).returning();
    await enqueueOrFail(job!.id, log);
    return reply.code(201).send({ job });
  });

  app.get("/ai-jobs", async () => {
    const rows = await db
      .select({
        id: aiJobs.id,
        bookId: aiJobs.bookId,
        bookTitle: books.title,
        kind: aiJobs.kind,
        status: aiJobs.status,
        stepsDone: aiJobs.stepsDone,
        stepsTotal: aiJobs.stepsTotal,
        inputTokens: aiJobs.inputTokens,
        outputTokens: aiJobs.outputTokens,
        error: aiJobs.error,
        createdAt: aiJobs.createdAt,
      })
      .from(aiJobs)
      .innerJoin(books, eq(books.id, aiJobs.bookId))
      .orderBy(desc(aiJobs.createdAt))
      .limit(100);
    return { jobs: rows };
  });

  app.get("/ai-jobs/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    const job = await db.query.aiJobs.findFirst({ where: eq(aiJobs.id, id) });
    if (!job) throw new HttpError(404, "AI job not found.");
    return { job };
  });

  app.post("/ai-jobs/:id/retry", async (req) => {
    const { id } = idParam.parse(req.params);
    const job = await db.query.aiJobs.findFirst({ where: eq(aiJobs.id, id) });
    if (!job) throw new HttpError(404, "AI job not found.");
    if (job.status !== "failed") throw new HttpError(409, "Only failed jobs can be retried.");
    const log = [...job.log, { at: new Date().toISOString(), level: "info" as const, message: "Retry queued. Finished steps are kept." }];
    const [updated] = await db.update(aiJobs).set({ status: "queued", error: null, log }).where(eq(aiJobs.id, id)).returning();
    await enqueueOrFail(id, log);
    return { job: updated };
  });

  // ─── Review ───────────────────────────────────────────────────────────

  /** Everything waiting for a decision, across books. */
  app.get("/review", async () => {
    const [sums, insights] = await Promise.all([
      db
        .select({
          id: summaries.id,
          bookId: summaries.bookId,
          bookTitle: books.title,
          length: summaries.length,
          chapterNumber: chapters.number,
          status: summaries.status,
          copiedRuns: summaries.copiedRuns,
          updatedAt: summaries.updatedAt,
        })
        .from(summaries)
        .innerJoin(books, eq(books.id, summaries.bookId))
        .leftJoin(chapters, eq(chapters.id, summaries.chapterId))
        .where(inArray(summaries.status, [...REVIEWABLE]))
        .orderBy(asc(books.title), asc(summaries.length), asc(chapters.number)),
      db
        .select({ id: bookInsights.id, bookId: bookInsights.bookId, bookTitle: books.title, kind: bookInsights.kind, status: bookInsights.status, copiedRuns: bookInsights.copiedRuns, updatedAt: bookInsights.updatedAt })
        .from(bookInsights)
        .innerJoin(books, eq(books.id, bookInsights.bookId))
        .where(inArray(bookInsights.status, [...REVIEWABLE]))
        .orderBy(asc(books.title)),
    ]);
    return {
      summaries: sums.map(({ copiedRuns: c, ...s }) => ({ ...s, copied: c.length })),
      insights: insights.map(({ copiedRuns: c, ...i }) => ({ ...i, copied: c.length })),
    };
  });

  async function summaryDetail(id: string) {
    const row = await db
      .select({ summary: summaries, bookTitle: books.title, bookSlug: books.slug, chapterNumber: chapters.number, chapterTitle: chapters.title })
      .from(summaries)
      .innerJoin(books, eq(books.id, summaries.bookId))
      .leftJoin(chapters, eq(chapters.id, summaries.chapterId))
      .where(eq(summaries.id, id))
      .limit(1);
    if (!row[0]) throw new HttpError(404, "Summary not found.");
    return row[0];
  }

  app.get("/summaries/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    return summaryDetail(id);
  });

  /** The book text a summary is checked against: its chapter, or the whole book. */
  async function sourcesFor(bookId: string, chapterId: string | null) {
    const list = await db
      .select({ textUrl: chapters.textUrl })
      .from(chapters)
      .where(chapterId ? eq(chapters.id, chapterId) : eq(chapters.bookId, bookId));
    return Promise.all(
      list.map(async (c) => {
        const { text, blockStarts } = await loadChapterText(storage, c.textUrl);
        return withBreaks(text, blockStarts);
      }),
    );
  }

  app.put("/summaries/:id", async (req) => {
    const admin = await requireAdmin(req);
    const { id } = idParam.parse(req.params);
    const body = summaryEditSchema.parse(req.body);
    const current = await db.query.summaries.findFirst({ where: eq(summaries.id, id) });
    if (!current) throw new HttpError(404, "Summary not found.");
    const patch: Partial<typeof summaries.$inferInsert> = {};
    if (body.text !== undefined && body.text !== current.text) {
      patch.text = body.text;
      patch.copiedRuns = copiedRuns(body.text, await sourcesFor(current.bookId, current.chapterId), COPY_RUN_WORDS);
      // Spoken audio no longer matches the words.
      patch.audioUrl = null;
      patch.audioDurationSec = null;
    }
    if (body.status) {
      patch.status = body.status;
      patch.reviewedByUserId = admin.id;
    }
    await db.transaction(async (tx) => {
      if (body.status === "published") {
        // One published summary per slot: the new one replaces the old.
        await tx
          .delete(summaries)
          .where(
            and(
              eq(summaries.bookId, current.bookId),
              eq(summaries.length, current.length),
              current.chapterId ? eq(summaries.chapterId, current.chapterId) : undefined,
              eq(summaries.status, "published"),
              ne(summaries.id, id),
            ),
          );
      }
      await tx.update(summaries).set(patch).where(eq(summaries.id, id));
    });
    return summaryDetail(id);
  });

  async function insightDetail(id: string) {
    const row = await db
      .select({ insight: bookInsights, bookTitle: books.title, bookSlug: books.slug, chapters: books.chapterCount })
      .from(bookInsights)
      .innerJoin(books, eq(books.id, bookInsights.bookId))
      .where(eq(bookInsights.id, id))
      .limit(1);
    if (!row[0]) throw new HttpError(404, "Not found.");
    return row[0];
  }

  app.get("/insights/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    return insightDetail(id);
  });

  app.put("/insights/:id", async (req) => {
    const admin = await requireAdmin(req);
    const { id } = idParam.parse(req.params);
    const body = insightEditSchema.parse(req.body);
    const current = await db.query.bookInsights.findFirst({ where: eq(bookInsights.id, id) });
    if (!current) throw new HttpError(404, "Not found.");
    const patch: Partial<typeof bookInsights.$inferInsert> = {};
    if (body.data !== undefined) {
      const data = insightDataSchema[current.kind as InsightKind].parse(body.data);
      patch.data = data;
      if (current.kind === "takeaways") {
        const text = (data as { title: string; body: string }[]).map((t) => `${t.title}. ${t.body}`).join("\n");
        patch.copiedRuns = copiedRuns(text, await sourcesFor(current.bookId, null), COPY_RUN_WORDS);
      }
    }
    if (body.status) {
      patch.status = body.status;
      patch.reviewedByUserId = admin.id;
    }
    await db.transaction(async (tx) => {
      if (body.status === "published") {
        await tx
          .delete(bookInsights)
          .where(and(eq(bookInsights.bookId, current.bookId), eq(bookInsights.kind, current.kind), eq(bookInsights.status, "published"), ne(bookInsights.id, id)));
      }
      await tx.update(bookInsights).set(patch).where(eq(bookInsights.id, id));
    });
    return insightDetail(id);
  });
};
