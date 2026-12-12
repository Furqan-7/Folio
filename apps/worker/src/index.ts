import { createDb } from "@folio/db";
import { claude, embedderFromEnv } from "@folio/ai";
import { HABIT_TICK_MINUTES, QUEUES, redisConnection, type AiJobData, type AudioJobData, type HabitJobData, type ImportJobData, type SubmissionJobData } from "@folio/shared";
import { createStorage } from "@folio/storage";
import { Queue, Worker } from "bullmq";
import { runAi } from "./ai/run";
import { runAudio } from "./audio/run";
import { elevenLabsTts, openAiTts } from "./audio/tts";
import { loadEnv } from "./env";
import { startMonitoring, watch } from "./monitoring";
import { createMailer, expoPusher } from "./habit/deliver";
import { runHabit } from "./habit/run";
import { runImport } from "./import";
import { createFetcher } from "./sources/fetch";
import { runSubmissionCheck } from "./submissions/check";
import { runSubmissionImport } from "./submissions/import";

const env = loadEnv();
startMonitoring(env.SENTRY_DSN, env.NODE_ENV);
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
watch(worker, "import");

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
watch(audioWorker, "audio");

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
watch(aiWorker, "ai");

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
watch(habitWorker, "habit");
// The reminder tick. Upserting keeps exactly one schedule however many workers start.
const habitQueue = new Queue<HabitJobData>(QUEUES.habit, { connection: redisConnection(env.REDIS_URL) });
await habitQueue.upsertJobScheduler("habit-tick", { every: HABIT_TICK_MINUTES * 60_000 }, { name: "tick", data: { kind: "tick" }, opts: { removeOnComplete: 100, removeOnFail: 500 } });

// Book submissions: automatic checks, then import once an admin approves.
const producers = {
  ai: new Queue<AiJobData>(QUEUES.ai, { connection: redisConnection(env.REDIS_URL) }),
  audio: new Queue<AudioJobData>(QUEUES.audio, { connection: redisConnection(env.REDIS_URL) }),
};
const retries = { attempts: 5, backoff: { type: "exponential", delay: 60_000 }, removeOnComplete: 1000, removeOnFail: 5000 } as const;
const submissionCtx = {
  db,
  storage: ctx.storage,
  fetcher: ctx.fetcher,
  openLibraryLookup: env.OPEN_LIBRARY_LOOKUP,
  llm: aiCtx.llm,
  clamav: env.CLAMAV_HOST ? { host: env.CLAMAV_HOST, port: env.CLAMAV_PORT } : null,
  mailer: habitCtx.mailer,
  webUrl: env.WEB_URL,
  enqueue: {
    ai: async (id: string) => void (await producers.ai.add("ai", { aiJobId: id }, retries)),
    audio: async (id: string) => void (await producers.audio.add("generate-audio", { audioJobId: id }, retries)),
    newBook: async (bookId: string) => void (await habitQueue.add("new_book", { kind: "new_book", bookId }, { removeOnComplete: 100, removeOnFail: 500 })),
  },
};
const submissionWorker = new Worker<SubmissionJobData>(
  QUEUES.submission,
  async (job) => {
    const outcome = job.data.kind === "check" ? await runSubmissionCheck(submissionCtx, job.data.submissionId) : await runSubmissionImport(submissionCtx, job.data);
    console.log(`[submission] ${job.data.kind} ${job.data.submissionId}: ${outcome.status}`);
    return outcome;
  },
  { connection: redisConnection(env.REDIS_URL), concurrency: 1 },
);
submissionWorker.on("ready", () => console.log("[worker] waiting for submission jobs"));
submissionWorker.on("error", (err) => console.error("[worker]", err));
watch(submissionWorker, "submission");

const close = async () => {
  await Promise.all([
    worker.close(),
    audioWorker.close(),
    aiWorker.close(),
    habitWorker.close(),
    submissionWorker.close(),
    habitQueue.close(),
    producers.ai.close(),
    producers.audio.close(),
  ]);
  await client.end();
  process.exit(0);
};
process.on("SIGINT", close);
process.on("SIGTERM", close);
