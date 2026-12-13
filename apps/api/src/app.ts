import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import type { Db, User } from "@folio/db";
import type { Storage } from "@folio/storage";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { fieldErrors } from "@folio/shared";
import type { Env } from "./env";
import { SESSION_COOKIE, userForSession } from "./lib/auth";
import type { DictionaryProvider } from "./lib/dictionary";
import type { Mailer } from "./lib/mailer";
import type { JobQueue } from "./lib/queue";
import type { Billing } from "./lib/billing";
import { billingRoutes } from "./routes/billing";
import { wrappedRoutes } from "./routes/wrapped";
import { submissionRoutes } from "./routes/submissions";
import { adminRoutes } from "./routes/admin";
import type { Embedder, Llm } from "@folio/ai";
import { adminAiRoutes } from "./routes/admin-ai";
import { adminAudioRoutes } from "./routes/admin-audio";
import { aiRoutes } from "./routes/ai";
import { authRoutes } from "./routes/auth";
import { bookRoutes } from "./routes/books";
import { fileRoutes } from "./routes/files";
import { accountRoutes } from "./routes/account";
import { peopleRoutes } from "./routes/people";
import { clubRoutes } from "./routes/clubs";
import { challengeRoutes } from "./routes/challenges";
import { habitRoutes } from "./routes/habit";
import { meRoutes } from "./routes/me";
import { siteRoutes } from "./routes/site";
import { adminAnalyticsRoutes } from "./routes/admin-analytics";
import { adminPdfRoutes } from "./routes/admin-pdf";

export interface Deps {
  env: Env;
  db: Db;
  storage: Storage;
  mailer: Mailer;
  queue: JobQueue;
  dictionary: DictionaryProvider;
  /** null when ANTHROPIC_API_KEY isn't set: Ask the book and Explain answer 503. */
  llm: Llm | null;
  embedder: Embedder | null;
  /** Stripe and Razorpay; either is null when not set up. */
  billing: Billing;
  /** Sends unexpected errors to error monitoring (Sentry when SENTRY_DSN is set). */
  reportError?: (err: Error, context: Record<string, unknown>) => void;
}

declare module "fastify" {
  interface FastifyRequest {
    user: User | null;
    /** The raw session token, from the cookie or an Authorization: Bearer header. */
    sessionToken: string | null;
  }
  interface FastifyInstance {
    deps: Deps;
  }
}

export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export async function requireUser(req: FastifyRequest): Promise<User> {
  if (!req.user) throw new HttpError(401, "Sign in to continue.");
  return req.user;
}

export async function requireAdmin(req: FastifyRequest): Promise<User> {
  const user = await requireUser(req);
  if (user.role !== "admin") throw new HttpError(403, "Admins only.");
  return user;
}

export async function buildApp(deps: Deps) {
  const { env } = deps;
  const app = Fastify({
    logger: env.NODE_ENV === "test" ? false : { level: env.NODE_ENV === "production" ? "info" : "debug" },
    trustProxy: env.TRUST_PROXY,
    bodyLimit: 1024 * 1024,
  });
  app.decorate("deps", deps);
  app.decorateRequest("user", null);
  app.decorateRequest("sessionToken", null);

  await app.register(cookie, { secret: env.AUTH_SECRET });
  await app.register(rateLimit, { global: false });
  await app.register(multipart, { limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

  const webOrigin = new URL(env.WEB_URL).origin;

  app.addHook("onRequest", async (req) => {
    // Browsers send Origin on cross-site requests. Refuse state changes from other sites.
    // (The session cookie is SameSite=Lax as well; this is a second lock on the door.)
    const origin = req.headers.origin;
    if (origin && req.method !== "GET" && req.method !== "HEAD" && origin !== webOrigin) {
      throw new HttpError(403, "Cross-site request refused.");
    }
    const bearer = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
    const token = bearer ?? req.cookies[SESSION_COOKIE] ?? null;
    if (token) {
      req.sessionToken = token;
      req.user = await userForSession(deps.db, token);
    }
  });

  app.setErrorHandler((err: Error & { statusCode?: number; validation?: unknown }, req, reply: FastifyReply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: "Check the highlighted fields.", fields: fieldErrors(err) });
    }
    if (err instanceof HttpError) {
      return reply.code(err.statusCode).send({ error: err.message, fields: err.fields });
    }
    if (err.statusCode === 429) {
      return reply.code(429).send({ error: "Too many attempts. Wait a minute and try again." });
    }
    if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
      return reply.code(err.statusCode).send({ error: err.message });
    }
    req.log.error(err);
    // Only the route and method: never the body, cookies or the reader's details.
    deps.reportError?.(err, { method: req.method, route: req.routeOptions.url ?? "unknown" });
    return reply.code(500).send({ error: "Something went wrong on our side. Try again in a moment." });
  });

  app.get("/health", async () => ({ ok: true }));
  await app.register(authRoutes, { prefix: "/auth" });
  await app.register(bookRoutes);
  await app.register(meRoutes, { prefix: "/me" });
  await app.register(habitRoutes, { prefix: "/me" });
  await app.register(accountRoutes, { prefix: "/me" });
  await app.register(peopleRoutes);
  await app.register(clubRoutes);
  await app.register(challengeRoutes);
  await app.register(billingRoutes);
  await app.register(wrappedRoutes);
  await app.register(submissionRoutes);
  await app.register(siteRoutes);
  await app.register(adminRoutes, { prefix: "/admin" });
  await app.register(adminAudioRoutes, { prefix: "/admin" });
  await app.register(adminAiRoutes, { prefix: "/admin" });
  await app.register(adminAnalyticsRoutes, { prefix: "/admin" });
  await app.register(adminPdfRoutes, { prefix: "/admin" });
  await app.register(aiRoutes);
  if (deps.storage.driver === "local") await app.register(fileRoutes, { prefix: "/files" });

  return app;
}
