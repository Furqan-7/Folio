import { createDb, eq, runMigrations, users } from "@folio/db";
import { createStorage } from "@folio/storage";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { AiError, type Embedder, type Llm } from "@folio/ai";
import { buildApp } from "../src/app";
import { loadEnv } from "../src/env";
import { memoryMailer } from "../src/lib/mailer";
import { createRazorpay, createStripe } from "../src/lib/billing";
import type { DictionaryProvider } from "../src/lib/dictionary";
import type { JobQueue } from "../src/lib/queue";
import type { HabitJobData, SubmissionJobData } from "@folio/shared";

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
  const submissionJobs: SubmissionJobData[] = [];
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
    async enqueueSubmission(d) {
      if (queueState.down) throw new Error("connect ECONNREFUSED 127.0.0.1:6379");
      submissionJobs.push(d);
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
  const providers = fakeProviders();
  const billing = {
    stripe: createStripe({ secretKey: "sk_test", webhookSecret: "whsec_test", priceMonthly: "price_m", priceYearly: "price_y", fetch: providers.fetch }),
    razorpay: createRazorpay({ keyId: "rzp_key", keySecret: "rzp_secret", webhookSecret: "rzp_whsec", planMonthly: "plan_m", planYearly: "plan_y", fetch: providers.fetch }),
  };
  const app = await buildApp({ env, db, storage, mailer, queue, dictionary, llm, embedder, billing });
  return {
    app,
    db,
    mailer,
    enqueued,
    habitJobs,
    submissionJobs,
    queueState,
    lookups,
    dictionaryState,
    aiState,
    storage,
    unit,
    providers,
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

type Json = Record<string, unknown>;

/**
 * Stripe and Razorpay as far as Folio uses them: prices, checkout, subscriptions, cancelling.
 * Tests change subscriptions here, then send the webhook the provider would.
 */
export function fakeProviders() {
  const state = {
    calls: [] as { method: string; url: string; body: string }[],
    stripe: new Map<string, Json>(),
    razorpay: new Map<string, Json>(),
    down: false,
  };
  let n = 0;
  const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = init?.body ? String(init.body) : "";
    state.calls.push({ method, url, body });
    if (state.down) return json(503, { error: { message: "Service unavailable", description: "Service unavailable" } });
    let m: RegExpMatchArray | null;
    if ((m = url.match(/api\.stripe\.com\/v1\/prices\/(.+)$/))) return json(200, { unit_amount: m[1] === "price_y" ? 99900 : 9900, currency: "inr" });
    if (url.endsWith("api.stripe.com/v1/checkout/sessions")) return json(200, { url: "https://checkout.stripe.test/c/1" });
    if (url.endsWith("api.stripe.com/v1/billing_portal/sessions")) return json(200, { url: "https://billing.stripe.test/p/1" });
    if ((m = url.match(/api\.stripe\.com\/v1\/subscriptions\/([^/]+)$/))) {
      const sub = state.stripe.get(decodeURIComponent(m[1]!));
      if (!sub) return json(404, { error: { message: "No such subscription" } });
      if (method === "POST") sub.cancel_at_period_end = new URLSearchParams(body).get("cancel_at_period_end") === "true";
      if (method === "DELETE") sub.status = "canceled";
      return json(200, sub);
    }
    if ((m = url.match(/api\.razorpay\.com\/v1\/plans\/(.+)$/))) return json(200, { item: { amount: m[1] === "plan_y" ? 149900 : 14900, currency: "INR" } });
    if (url.endsWith("api.razorpay.com/v1/subscriptions") && method === "POST") {
      const b = JSON.parse(body) as Json;
      const id = `sub_R${++n}`;
      state.razorpay.set(id, { id, plan_id: b.plan_id, status: "created", notes: b.notes, short_url: `https://rzp.test/i/${id}` });
      return json(200, state.razorpay.get(id));
    }
    if ((m = url.match(/api\.razorpay\.com\/v1\/subscriptions\/([^/]+)\/cancel$/))) {
      const sub = state.razorpay.get(m[1]!);
      if (!sub) return json(400, { error: { description: "No such subscription" } });
      if ((JSON.parse(body) as Json).cancel_at_cycle_end === 0) sub.status = "cancelled";
      return json(200, sub);
    }
    if ((m = url.match(/api\.razorpay\.com\/v1\/subscriptions\/([^/]+)$/))) {
      const sub = state.razorpay.get(m[1]!);
      return sub ? json(200, sub) : json(400, { error: { description: "No such subscription" } });
    }
    return json(404, { error: { message: "Not found" } });
  };
  return { ...state, state, fetch };
}
