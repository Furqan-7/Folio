import { and, eq, oauthAccounts, sessions, users, type Db, type User } from "@folio/db";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  verifyEmailSchema,
} from "@folio/shared";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { HttpError, requireUser } from "../app";
import {
  SESSION_COOKIE,
  consumeToken,
  createSession,
  deleteAllSessions,
  deleteSession,
  issueToken,
  publicUser,
  safeNext,
} from "../lib/auth";
import { hashPassword, newToken, verifyPassword } from "../lib/crypto";
import { exchangeGoogleCode, googleAuthUrl, verifyGoogleIdToken, type GoogleProfile } from "../lib/google";
import { emails } from "../lib/mailer";

const OAUTH_COOKIE = "folio_oauth";

/** A fixed hash to compare against when an email is unknown, so sign-in takes the same time either way. */
let decoyHash: Promise<string> | null = null;

export const authRoutes: FastifyPluginAsync = async (app) => {
  const { db, env, mailer } = app.deps;
  const secure = env.NODE_ENV === "production";
  const isMobile = (req: FastifyRequest) => req.headers["x-folio-client"] === "mobile";

  async function signIn(req: FastifyRequest, reply: FastifyReply, user: User) {
    const { token, expiresAt } = await createSession(db, user.id, req.headers["user-agent"]);
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      expires: expiresAt,
    });
    // Mobile apps keep the token themselves and send it as a Bearer header.
    return isMobile(req) ? { user: publicUser(user), token } : { user: publicUser(user) };
  }

  async function sendVerification(user: User) {
    const token = await issueToken(db, user.id, "verify_email");
    const link = `${env.WEB_URL}/verify-email?token=${token}`;
    await mailer.send({ to: user.email, ...emails.verify(user.name, link) });
  }

  const strict = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };
  const veryStrict = { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } };

  app.get("/me", async (req) => ({ user: req.user ? publicUser(req.user) : null }));

  app.post("/signup", strict, async (req, reply) => {
    const input = signUpSchema.parse(req.body);
    const existing = await db.query.users.findFirst({ where: eq(users.email, input.email) });
    if (existing) {
      throw new HttpError(409, "An account with this email already exists. Sign in instead.", {
        email: "An account with this email already exists.",
      });
    }
    const [user] = await db
      .insert(users)
      .values({ name: input.name, email: input.email, passwordHash: await hashPassword(input.password) })
      .returning();
    await sendVerification(user!);
    return reply.code(201).send(await signIn(req, reply, user!));
  });

  app.post("/signin", strict, async (req, reply) => {
    const input = signInSchema.parse(req.body);
    const user = await db.query.users.findFirst({ where: eq(users.email, input.email) });
    const hash = user?.passwordHash ?? (await (decoyHash ??= hashPassword(newToken())));
    const ok = await verifyPassword(input.password, hash);
    if (!user || !ok) {
      if (user && !user.passwordHash) {
        throw new HttpError(400, "This account signs in with Google. Use “Continue with Google”, or reset your password to add one.");
      }
      throw new HttpError(400, "The email or password is not right.");
    }
    return signIn(req, reply, user);
  });

  app.post("/signout", async (req, reply) => {
    if (req.sessionToken) await deleteSession(db, req.sessionToken);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  app.post("/signout-all", async (req, reply) => {
    const user = await requireUser(req);
    await deleteAllSessions(db, user.id);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  app.post("/verify-email", strict, async (req) => {
    const { token } = verifyEmailSchema.parse(req.body);
    const userId = await consumeToken(db, token, "verify_email");
    if (!userId) throw new HttpError(400, "This link has expired or was already used. Send a new one from your account.");
    await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
    return { ok: true };
  });

  app.post("/resend-verification", veryStrict, async (req) => {
    const user = await requireUser(req);
    if (user.emailVerifiedAt) return { ok: true, alreadyVerified: true };
    await sendVerification(user);
    return { ok: true };
  });

  app.post("/forgot-password", veryStrict, async (req) => {
    const { email } = forgotPasswordSchema.parse(req.body);
    const user = await db.query.users.findFirst({ where: eq(users.email, email) });
    if (user) {
      const token = await issueToken(db, user.id, "reset_password");
      await mailer.send({ to: user.email, ...emails.reset(user.name, `${env.WEB_URL}/reset-password?token=${token}`) });
    }
    // Same answer either way, so this form can't be used to find out who has an account.
    return { ok: true };
  });

  app.post("/reset-password", strict, async (req, reply) => {
    const input = resetPasswordSchema.parse(req.body);
    const userId = await consumeToken(db, input.token, "reset_password");
    if (!userId) throw new HttpError(400, "This reset link has expired or was already used. Ask for a new one.");
    const [user] = await db
      .update(users)
      .set({ passwordHash: await hashPassword(input.password), emailVerifiedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    // A reset signs out every device, in case the old password leaked.
    await deleteAllSessions(db, userId);
    return signIn(req, reply, user!);
  });

  // ─── Google ───────────────────────────────────────────────────────────────

  const redirectUri = `${env.WEB_URL}/api/auth/google/callback`;
  const googleReady = () => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

  app.get("/google", async (req, reply) => {
    const next = safeNext((req.query as { next?: string }).next);
    if (!googleReady()) return reply.redirect(`/signin?error=google_unavailable`);
    const state = newToken(16);
    const verifier = newToken(32);
    reply.setCookie(OAUTH_COOKIE, JSON.stringify({ state, verifier, next }), {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 600,
      signed: true,
    });
    return reply.redirect(googleAuthUrl({ clientId: env.GOOGLE_CLIENT_ID, redirectUri, state, verifier }));
  });

  app.get("/google/callback", async (req, reply) => {
    const q = req.query as { code?: string; state?: string; error?: string };
    const raw = req.cookies[OAUTH_COOKIE];
    reply.clearCookie(OAUTH_COOKIE, { path: "/" });
    const unsigned = raw ? req.unsignCookie(raw) : null;
    let saved: { state: string; verifier: string; next: string } | null = null;
    try {
      saved = unsigned?.valid && unsigned.value ? JSON.parse(unsigned.value) : null;
    } catch {
      saved = null;
    }
    if (q.error || !q.code || !saved || saved.state !== q.state) {
      return reply.redirect(`/signin?error=google_failed`);
    }
    try {
      const profile = await exchangeGoogleCode({
        code: q.code,
        verifier: saved.verifier,
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        redirectUri,
      });
      const user = await upsertGoogleUser(db, profile);
      await signIn(req, reply, user);
      return reply.redirect(safeNext(saved.next));
    } catch (err) {
      req.log.warn({ err }, "Google sign in failed");
      return reply.redirect(`/signin?error=google_failed`);
    }
  });

  /** Mobile: the app signs in with Google natively and hands us the ID token. */
  app.post("/google/id-token", strict, async (req, reply) => {
    const { idToken } = z.object({ idToken: z.string().min(20).max(5000) }).parse(req.body);
    const allowed = [env.GOOGLE_CLIENT_ID, ...env.GOOGLE_EXTRA_CLIENT_IDS.split(",")].map((s) => s.trim()).filter(Boolean);
    if (!allowed.length) throw new HttpError(503, "Google sign in is not set up yet.");
    let profile: GoogleProfile;
    try {
      profile = await verifyGoogleIdToken(idToken, allowed);
    } catch {
      throw new HttpError(401, "Google sign in failed. Try again.");
    }
    return signIn(req, reply, await upsertGoogleUser(db, profile));
  });
};

/**
 * Finds the account for a Google profile, links Google to an existing email account (only when
 * Google says the email is verified), or creates a new account.
 */
export async function upsertGoogleUser(db: Db, profile: GoogleProfile): Promise<User> {
  if (!profile.emailVerified) throw new Error("Google account email is not verified.");
  return db.transaction(async (tx) => {
    const linked = await tx
      .select({ user: users })
      .from(oauthAccounts)
      .innerJoin(users, eq(users.id, oauthAccounts.userId))
      .where(and(eq(oauthAccounts.provider, "google"), eq(oauthAccounts.providerAccountId, profile.sub)))
      .limit(1);
    if (linked[0]) return linked[0].user;

    let user = await tx.query.users.findFirst({ where: eq(users.email, profile.email) });
    if (user) {
      if (!user.emailVerifiedAt) {
        // Whoever made the email account never proved they own the address; Google just did.
        // Drop the unproven password so it can't be used to get into the Google user's account.
        [user] = await tx
          .update(users)
          .set({ emailVerifiedAt: new Date(), passwordHash: null })
          .where(eq(users.id, user.id))
          .returning();
        await tx.delete(sessions).where(eq(sessions.userId, user!.id));
      }
    } else {
      [user] = await tx
        .insert(users)
        .values({ name: profile.name, email: profile.email, avatarUrl: profile.picture, emailVerifiedAt: new Date() })
        .returning();
    }
    await tx.insert(oauthAccounts).values({ userId: user!.id, provider: "google", providerAccountId: profile.sub });
    return user!;
  });
}

