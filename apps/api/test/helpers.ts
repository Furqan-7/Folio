import { createDb, eq, runMigrations, users } from "@folio/db";
import { createStorage } from "@folio/storage";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { AiError, type Embedder, type Llm } from "@folio/ai";
import { buildApp } from "../src/app";
import { loadEnv } from "../src/env";
import { memoryMailer } from "../src/lib/mailer";
import type { DictionaryProvider } from "../src/lib/dictionary";
import type { JobQueue } from "../src/lib/queue";
import type { HabitJobData } from "@folio/shared";

const BASE = process.env.TEST_DATABASE_URL ?? "postgres://folio:folio@localhost:5432/folio_test";

/** Recreates the test database, runs migrations and builds the app with in-memory mail and queue. */
export async function setup() {
  const url = new URL(BASE);
  const dbName = url.pathname.slice(1);
  const adminUrl = new URL(BASE);
  adminUrl.pathname = "/postgres";
  const admin = createDb(adminUrl.toString(), { max: 1 }).client;
  await admin.unsafe(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
  await admin.unsafe(`CREATE DATABASE "${dbName}"`);
  await admin.end();

  const { db, client } = createDb(BASE, { max: 5 });
  await runMigrations(db);

  const env = loadEnv({
    NODE_ENV: "test",
    DATABASE_URL: BASE,
    AUTH_SECRET: "test-secret-test-secret-test-secret-123",
    WEB_URL: "http://localhost:3000",
    STORAGE_DRIVER: "local",
    LOCAL_STORAGE_DIR: await mkdtemp(path.join(tmpdir(), "folio-test-")),
  });
  const mailer = memoryMailer();
  const enqueued: string[] = [];
  const habitJobs: HabitJobData[] = [];
  const queueState = { down: false };
  const queue: JobQueue = {
    async enqueueImport(d) {
      if (queueState.down) throw new Error("connect ECONNREFUSED 127.0.0.1:6379");
      enqueued.push(d.importJobId);
    },
    async enqueueAudio(d) {
      if (queueState.down) throw new Error("connect ECONNREFUSED 127.0.0.1:6379");
      enqueued.push(d.audioJobId);
    },
    async enqueueHabit(d) {
      habitJobs.push(d);
    },
    async enqueueAi(d) {
      if (queueState.down) throw new Error("connect ECONNREFUSED 127.0.0.1:6379");
      enqueued.push(d.aiJobId);
    },
    async close() {},
  };
  // Stand-ins for Claude and the embeddings provider. Each vector marks the passage's chapter
  // number, and the question's vector points at the chapter named in it ("chapter 2" -> 2).
  const aiState = { prompts: [] as string[], systems: [] as string[], answer: { answer: "Because of the ball.", sources: [1] }, down: false };
  const llm: Llm = {
    name: "Fake Claude",
    async text(req) {
      if (aiState.down) throw new AiError("Claude is rate limiting Folio. Try again in a minute.", true);
      aiState.prompts.push(req.prompt);
      aiState.systems.push(req.system);
      return { text: "In plain words: this passage means something simple.", usage: { inputTokens: 1, outputTokens: 1 } };
    },
    async json(req) {
      if (aiState.down) throw new AiError("Claude is rate limiting Folio. Try again in a minute.", true);
      aiState.prompts.push(req.prompt);
      aiState.systems.push(req.system);
      return { data: aiState.answer as never, usage: { inputTokens: 1, outputTokens: 1 } };
    },
  };
  const unit = (k: number) => Array.from({ length: 1024 }, (_, i) => (i === k ? 1 : 0));
  const embedder: Embedder = {
    name: "Fake",
    model: "fake-1",
    async embed(texts) {
      return { vectors: texts.map((t) => unit(Number(/chapter (\d+)/i.exec(t)?.[1] ?? 0))), tokens: 1 };
    },
  };
  const storage = createStorage(env);
  const lookups: string[] = [];
  const dictionaryState = { down: false };
  const dictionary: DictionaryProvider = {
    name: "test",
    async lookup(word) {
      if (dictionaryState.down) throw new Error("dictionary unreachable");
      lookups.push(word);
      if (word === "zzxq") return null;
      return {
        word,
        phonetic: null,
        meanings: [{ partOfSpeech: "noun", definitions: [{ definition: `Meaning of ${word}`, example: null }] }],
        source: { name: "Test", url: "http://x", license: "CC BY-SA 3.0", licenseUrl: "http://x" },
      };
    },
  };
  const app = await buildApp({ env, db, storage, mailer, queue, dictionary, llm, embedder });
  return {
    app,
    db,
    mailer,
    enqueued,
    habitJobs,
    queueState,
    lookups,
    dictionaryState,
    aiState,
    storage,
    unit,
    async teardown() {
      await app.close();
      await client.end();
    },
    async makeAdmin(email: string) {
      await db.update(users).set({ role: "admin" }).where(eq(users.email, email));
    },
  };
}

/** Pulls the session cookie out of a response, ready to send back. */
export function sessionCookie(res: { cookies: { name: string; value: string }[] }): string {
  const c = res.cookies.find((x) => x.name === "folio_session");
  if (!c) throw new Error("No session cookie set");
  return `folio_session=${c.value}`;
}

export function tokenFromEmail(text: string): string {
  const m = text.match(/token=([A-Za-z0-9_-]+)/);
  if (!m?.[1]) throw new Error("No token in email");
  return m[1];
}
