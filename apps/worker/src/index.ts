import { createDb } from "@folio/db";
import { QUEUES, redisConnection, type ImportJobData } from "@folio/shared";
import { createStorage } from "@folio/storage";
import { Worker } from "bullmq";
import { loadEnv } from "./env";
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

const close = async () => {
  await worker.close();
  await client.end();
  process.exit(0);
};
process.on("SIGINT", close);
process.on("SIGTERM", close);
