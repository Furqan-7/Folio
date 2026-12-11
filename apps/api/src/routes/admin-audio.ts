import { and, audioJobs, audioTracks, books, chapters, count, desc, eq, inArray, or, sql, type ImportLogEntry } from "@folio/db";
import { generateAudioSchema, voiceById, VOICES } from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireAdmin } from "../app";

const idParam = z.object({ id: z.uuid() });

/** Admin: generate, inspect and remove a book's audio. Registered under /admin. */
export const adminAudioRoutes: FastifyPluginAsync = async (app) => {
  const { db, queue } = app.deps;

  app.addHook("onRequest", async (req) => {
    await requireAdmin(req);
  });

  async function enqueueOrFail(id: string, log: ImportLogEntry[]) {
    try {
      await queue.enqueueAudio({ audioJobId: id });
    } catch (err) {
      app.log.error({ err }, "Could not queue audio");
      const error = "Couldn't reach the job queue (Redis). Check it is running, then retry.";
      await db
        .update(audioJobs)
        .set({ status: "failed", error, log: [...log, { at: new Date().toISOString(), level: "error", message: error }] })
        .where(eq(audioJobs.id, id));
      throw new HttpError(503, error);
    }
  }

  /** Audio coverage of a book: for each voice, how many chapters have audio. */
  app.get("/books/:id/audio", async (req) => {
    const { id } = idParam.parse(req.params);
    const total = (await db.select({ n: count() }).from(chapters).where(eq(chapters.bookId, id)))[0]?.n ?? 0;
    const rows = await db
      .select({ voiceId: audioTracks.voiceId, chapters: count(), seconds: sql<number>`sum(${audioTracks.durationSec})`.mapWith(Number) })
      .from(audioTracks)
      .innerJoin(chapters, eq(chapters.id, audioTracks.chapterId))
      .where(eq(chapters.bookId, id))
      .groupBy(audioTracks.voiceId);
    const jobs = await db.select().from(audioJobs).where(eq(audioJobs.bookId, id)).orderBy(desc(audioJobs.createdAt)).limit(20);
    return {
      chapters: total,
      voices: VOICES.map((v) => ({ ...v, ...(rows.find((r) => r.voiceId === v.id) ?? { chapters: 0, seconds: 0 }) })),
      jobs,
    };
  });

  app.post("/books/:id/audio", async (req, reply) => {
    const admin = await requireAdmin(req);
    const { id } = idParam.parse(req.params);
    const { voiceId } = generateAudioSchema.parse(req.body);
    const book = await db.query.books.findFirst({ where: eq(books.id, id) });
    if (!book) throw new HttpError(404, "Book not found.");
    if (book.status === "taken_down" || !book.rightsCheck?.publishable) {
      throw new HttpError(422, "AI audio counts as an audiobook: generate it only once the book passes its rights check.");
    }
    const running = await db.query.audioJobs.findFirst({
      where: and(eq(audioJobs.bookId, id), eq(audioJobs.voiceId, voiceId), or(eq(audioJobs.status, "queued"), eq(audioJobs.status, "running"))),
    });
    if (running) return reply.code(200).send({ job: running });
    const log: ImportLogEntry[] = [{ at: new Date().toISOString(), level: "info", message: `Queued by ${admin.email} in ${voiceById(voiceId)!.label}.` }];
    const [job] = await db.insert(audioJobs).values({ bookId: id, voiceId, createdByUserId: admin.id, log }).returning();
    await enqueueOrFail(job!.id, log);
    return reply.code(201).send({ job });
  });

  /** Removes a voice's audio from a book (the files stay in storage; nothing links to them). */
  app.delete("/books/:id/audio/:voiceId", async (req) => {
    const { id, voiceId } = z.object({ id: z.uuid(), voiceId: z.string().max(60) }).parse(req.params);
    const ids = (await db.select({ id: chapters.id }).from(chapters).where(eq(chapters.bookId, id))).map((c) => c.id);
    if (ids.length) await db.delete(audioTracks).where(and(eq(audioTracks.voiceId, voiceId), inArray(audioTracks.chapterId, ids)));
    return { ok: true };
  });

  app.get("/audio-jobs", async () => {
    const rows = await db
      .select({
        id: audioJobs.id,
        bookId: audioJobs.bookId,
        bookTitle: books.title,
        voiceId: audioJobs.voiceId,
        status: audioJobs.status,
        chaptersDone: audioJobs.chaptersDone,
        chaptersTotal: audioJobs.chaptersTotal,
        characters: audioJobs.characters,
        error: audioJobs.error,
        createdAt: audioJobs.createdAt,
        updatedAt: audioJobs.updatedAt,
      })
      .from(audioJobs)
      .innerJoin(books, eq(books.id, audioJobs.bookId))
      .orderBy(desc(audioJobs.createdAt))
      .limit(100);
    return { jobs: rows };
  });

  app.get("/audio-jobs/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    const job = await db.query.audioJobs.findFirst({ where: eq(audioJobs.id, id) });
    if (!job) throw new HttpError(404, "Audio job not found.");
    return { job };
  });

  app.post("/audio-jobs/:id/retry", async (req) => {
    const { id } = idParam.parse(req.params);
    const job = await db.query.audioJobs.findFirst({ where: eq(audioJobs.id, id) });
    if (!job) throw new HttpError(404, "Audio job not found.");
    if (job.status !== "failed") throw new HttpError(409, "Only failed jobs can be retried.");
    const log = [...job.log, { at: new Date().toISOString(), level: "info" as const, message: "Retry queued. Finished chapters are kept." }];
    const [updated] = await db.update(audioJobs).set({ status: "queued", error: null, log }).where(eq(audioJobs.id, id)).returning();
    await enqueueOrFail(id, log);
    return { job: updated };
  });
};
