import { and, authTokens, eq, gt, isNull, ne, sessions, users, type Db, type User } from "@folio/db";
import { newToken, sha256 } from "./crypto";

export const SESSION_COOKIE = "folio_session";
export const SESSION_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

export const TOKEN_TTL = {
  verify_email: DAY,
  reset_password: 60 * 60 * 1000,
} as const;

/** What the API sends about a user. Never includes the password hash. */
export function publicUser(u: User) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    emailVerified: Boolean(u.emailVerifiedAt),
    username: u.username,
    avatarUrl: u.avatarUrl,
    bio: u.bio,
    isProfilePublic: u.isProfilePublic,
    favouriteGenreIds: u.favouriteGenreIds,
    plan: u.plan,
    role: u.role,
    hasPassword: Boolean(u.passwordHash),
    createdAt: u.createdAt,
  };
}
export type PublicUser = ReturnType<typeof publicUser>;

export async function createSession(db: Db, userId: string, userAgent?: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
  await db.insert(sessions).values({ idHash: sha256(token), userId, userAgent: userAgent?.slice(0, 300), expiresAt });
  return { token, expiresAt };
}

/**
 * Looks up the session for a raw token. Sessions slide: each day of use pushes the expiry out to
 * 30 days again, so an active reader stays signed in.
 */
export async function userForSession(db: Db, token: string): Promise<User | null> {
  const idHash = sha256(token);
  const rows = await db
    .select({ user: users, session: sessions })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.idHash, idHash), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (Date.now() - row.session.lastSeenAt.getTime() > DAY) {
    await db
      .update(sessions)
      .set({ lastSeenAt: new Date(), expiresAt: new Date(Date.now() + SESSION_DAYS * DAY) })
      .where(eq(sessions.idHash, idHash));
  }
  return row.user;
}

export async function deleteSession(db: Db, token: string) {
  await db.delete(sessions).where(eq(sessions.idHash, sha256(token)));
}

/** Signs out every device, or every device but the one holding `keepToken`. */
export async function deleteAllSessions(db: Db, userId: string, keepToken?: string) {
  await db.delete(sessions).where(and(eq(sessions.userId, userId), keepToken ? ne(sessions.idHash, sha256(keepToken)) : undefined));
}

/** Creates a one-time token (email verification or password reset). Older unused ones of the same type stop working. */
export async function issueToken(db: Db, userId: string, type: keyof typeof TOKEN_TTL) {
  const token = newToken();
  await db.transaction(async (tx) => {
    await tx
      .update(authTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(authTokens.userId, userId), eq(authTokens.type, type), isNull(authTokens.usedAt)));
    await tx.insert(authTokens).values({
      tokenHash: sha256(token),
      userId,
      type,
      expiresAt: new Date(Date.now() + TOKEN_TTL[type]),
    });
  });
  return token;
}

/** Marks a one-time token used and returns its user id, or null if it is unknown, used or expired. */
export async function consumeToken(db: Db, token: string, type: keyof typeof TOKEN_TTL): Promise<string | null> {
  const rows = await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(authTokens.tokenHash, sha256(token)),
        eq(authTokens.type, type),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .returning({ userId: authTokens.userId });
  return rows[0]?.userId ?? null;
}

/** Only same-site relative paths, so a crafted link can't send someone to another site after sign in. */
export function safeNext(next: unknown, fallback = "/"): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next.slice(0, 500);
}
