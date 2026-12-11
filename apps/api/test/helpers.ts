import { createDb, eq, runMigrations, users } from "@folio/db";
import { createStorage } from "@folio/storage";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildApp } from "../src/app";
import { loadEnv } from "../src/env";
import { memoryMailer } from "../src/lib/mailer";
import type { DictionaryProvider } from "../src/lib/dictionary";
import type { JobQueue } from "../src/lib/queue";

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
    async close() {},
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
  const app = await buildApp({ env, db, storage, mailer, queue, dictionary });
  return {
    app,
    db,
    mailer,
    enqueued,
    queueState,
    lookups,
    dictionaryState,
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
