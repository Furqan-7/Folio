import { createDb } from "@folio/db";
import { claude, embedderFromEnv } from "@folio/ai";
import { HABIT_TICK_MINUTES, QUEUES, redisConnection, type AiJobData, type AudioJobData, type HabitJobData, type ImportJobData } from "@folio/shared";
import { createStorage } from "@folio/storage";
import { Queue, Worker } from "bullmq";
import { runAi } from "./ai/run";
import { runAudio } from "./audio/run";
import { elevenLabsTts, openAiTts } from "./audio/tts";
import { loadEnv } from "./env";
import { createMailer, expoPusher } from "./habit/deliver";
import { runHabit } from "./habit/run";
import { runImport } from "./import";
import { createFetcher } from "./sources/fetch";

const env = loadEnv();
const { db, client } = createDb(env.DATABASE_URL, { max: 4 });
const ctx = {
  db,
  storage: createStorage(env),
  fetcher: createFetcher(env.IMPORT_USER_AGENT),
  gutenbergMirrorUrl: env.GUTENBERG_MIRROR_URL,
  openLibraryLookup: env.OPEN_LIBRARY_LOOKUP,
};

// One import at a time: polite to the sources, and imports are not urgent.
const worker = new Worker<ImportJobData>(
  QUEUES.import,
  async (job) => {
    const last = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    const outcome = await runImport(ctx, job.data.importJobId, last);
    console.log(`[import] ${job.data.importJobId}: ${outcome.status}${outcome.error ? ` (${outcome.error})` : ""}`);
    // Throwing hands the job back to BullMQ, which retries it with backoff.
    if (outcome.status === "retry") throw new Error(outcome.error);
    return outcome;
  },
  { connection: redisConnection(env.REDIS_URL), concurrency: 1 },
);

worker.on("ready", () => console.log("[worker] waiting for import jobs"));
worker.on("error", (err) => console.error("[worker]", err));

const audioCtx = {
  db,
  storage: ctx.storage,
  providers: {
    openai: env.OPENAI_API_KEY ? openAiTts({ apiKey: env.OPENAI_API_KEY, model: env.OPENAI_TTS_MODEL }) : undefined,
    elevenlabs: env.ELEVENLABS_API_KEY ? elevenLabsTts({ apiKey: env.ELEVENLABS_API_KEY, model: env.ELEVENLABS_MODEL }) : undefined,
  },
};
const audioWorker = new Worker<AudioJobData>(
  QUEUES.audio,
  async (job) => {
    const last = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    const outcome = await runAudio(audioCtx, job.data.audioJobId, last);
    console.log(`[audio] ${job.data.audioJobId}: ${outcome.status}${outcome.error ? ` (${outcome.error})` : ""}`);
    if (outcome.status === "retry") throw new Error(outcome.error);
    return outcome;
  },
  { connection: redisConnection(env.REDIS_URL), concurrency: 1 },
);
audioWorker.on("ready", () => console.log("[worker] waiting for audio jobs"));
audioWorker.on("error", (err) => console.error("[worker]", err));

const aiCtx = {
  db,
  storage: ctx.storage,
  llm: env.ANTHROPIC_API_KEY ? claude({ apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL }) : null,
  embedder: embedderFromEnv(env),
  tts: audioCtx.providers,
};
const aiWorker = new Worker<AiJobData>(
  QUEUES.ai,
  async (job) => {
    const last = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    const outcome = await runAi(aiCtx, job.data.aiJobId, last);
    console.log(`[ai] ${job.data.aiJobId}: ${outcome.status}${outcome.error ? ` (${outcome.error})` : ""}`);
    if (outcome.status === "retry") throw new Error(outcome.error);
    return outcome;
  },
  { connection: redisConnection(env.REDIS_URL), concurrency: 1 },
);
aiWorker.on("ready", () => console.log("[worker] waiting for AI jobs"));
aiWorker.on("error", (err) => console.error("[worker]", err));

const habitCtx = {
  db,
  pusher: expoPusher({ accessToken: env.EXPO_ACCESS_TOKEN }),
  mailer: createMailer({ smtpUrl: env.SMTP_URL, from: env.MAIL_FROM }),
  webUrl: env.WEB_URL,
};
const habitWorker = new Worker<HabitJobData>(
  QUEUES.habit,
  async (job) => {
    const result = await runHabit(habitCtx, job.data);
    if (result.sent) console.log(`[habit] ${job.data.kind}: ${result.sent} sent`);
    return result;
  },
  { connection: redisConnection(env.REDIS_URL), concurrency: 1 },
);
habitWorker.on("ready", () => console.log("[worker] waiting for habit jobs"));
habitWorker.on("error", (err) => console.error("[worker]", err));
// The reminder tick. Upserting keeps exactly one schedule however many workers start.
const habitQueue = new Queue<HabitJobData>(QUEUES.habit, { connection: redisConnection(env.REDIS_URL) });
await habitQueue.upsertJobScheduler("habit-tick", { every: HABIT_TICK_MINUTES * 60_000 }, { name: "tick", data: { kind: "tick" }, opts: { removeOnComplete: 100, removeOnFail: 500 } });

const close = async () => {
  await Promise.all([worker.close(), audioWorker.close(), aiWorker.close(), habitWorker.close(), habitQueue.close()]);
  await client.end();
  process.exit(0);
};
process.on("SIGINT", close);
process.on("SIGTERM", close);
