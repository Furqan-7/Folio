import { claude, embedderFromEnv } from "@folio/ai";
import { createDb } from "@folio/db";
import { createStorage } from "@folio/storage";
import { buildApp } from "./app";
import { loadEnv } from "./env";
import { freeDictionary } from "./lib/dictionary";
import { createMailer } from "./lib/mailer";
import { createJobQueue } from "./lib/queue";
import { billingFromEnv } from "./lib/billing";
import { errorReporter } from "./lib/monitoring";

const env = loadEnv();
const { db, client } = createDb(env.DATABASE_URL);
const storage = createStorage(env);
const queue = createJobQueue(env.REDIS_URL);
const mailer = createMailer({ smtpUrl: env.SMTP_URL, from: env.MAIL_FROM, log: (m) => console.log(m) });

const app = await buildApp({ env, db, storage, mailer, queue, dictionary: freeDictionary(),
  llm: env.ANTHROPIC_API_KEY ? claude({ apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL }) : null,
  embedder: embedderFromEnv(env),
  billing: billingFromEnv(env),
  reportError: errorReporter(env),
});

const close = async () => {
  await app.close();
  await queue.close();
  await client.end();
  process.exit(0);
};
process.on("SIGINT", close);
process.on("SIGTERM", close);

await app.listen({ port: env.API_PORT, host: "0.0.0.0" });
