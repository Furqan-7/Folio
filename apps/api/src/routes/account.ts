import {
  and,
  askMessages,
  bookmarks,
  bookReports,
  bookSubmissions,
  eq,
  follows,
  goals,
  highlights,
  notifications,
  readingSessions,
  reviews,
  sql,
  streaks,
  userBadges,
  userBooks,
  users,
} from "@folio/db";
import { changePasswordSchema, deleteAccountSchema, featureEventSchema, privacySchema, profileSchema } from "@folio/shared";
import { randomBytes } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import { HttpError, requireUser } from "../app";
import { deleteAllSessions, publicUser } from "../lib/auth";
import { hashPassword, verifyPassword } from "../lib/crypto";
import { track } from "../lib/features";
import { cancelAllSubscriptions } from "./billing";
import { IMAGE_TYPES, looksLikeImage } from "../lib/images";

/**
 * The reader's account: profile, photo, password, privacy, a copy of their data, and deleting it all.
 * Registered under /me.
 */
export const accountRoutes: FastifyPluginAsync = async (app) => {
  const { db, storage } = app.deps;

  app.addHook("preHandler", async (req) => {
    await requireUser(req);
  });

  app.put("/profile", async (req) => {
    const input = profileSchema.parse(req.body);
    const me = req.user!;
    if (input.isProfilePublic && !input.username) {
      throw new HttpError(400, "Choose a username so your public profile has a link.", { username: "Choose a username." });
    }
    if (input.username && input.username !== me.username?.toLowerCase()) {
      const taken = await db.query.users.findFirst({ where: sql`lower(${users.username}) = ${input.username}`, columns: { id: true } });
      if (taken && taken.id !== me.id) throw new HttpError(409, "That username is taken.", { username: "That username is taken." });
    }
    try {
      const [user] = await db
        .update(users)
        .set({ name: input.name, username: input.username, bio: input.bio, isProfilePublic: input.isProfilePublic, favouriteGenreIds: input.favouriteGenreIds, updatedAt: new Date() })
        .where(eq(users.id, me.id))
        .returning();
      return { user: publicUser(user!) };
    } catch (err) {
      // Two people picking the same name at the same moment: the unique index decides.
      if ((err as { code?: string }).code === "23505") throw new HttpError(409, "That username is taken.", { username: "That username is taken." });
      throw err;
    }
  });

  app.post("/avatar", async (req) => {
    const file = await req.file();
    if (!file) throw new HttpError(400, "Choose a photo to upload.");
    const ext = IMAGE_TYPES[file.mimetype];
    if (!ext) throw new HttpError(400, "Use a JPEG, PNG or WebP image.");
    const body = await file.toBuffer();
    if (file.file.truncated || body.length > 2 * 1024 * 1024) throw new HttpError(400, "The photo must be 2 MB or smaller.");
    if (!looksLikeImage(body, ext)) throw new HttpError(400, "That file is not a valid image.");
    const me = req.user!;
    const avatarUrl = await storage.putPublic(`avatars/${me.id}/${randomBytes(6).toString("hex")}.${ext}`, body, file.mimetype);
    await removeAvatar(me.avatarUrl);
    const [user] = await db.update(users).set({ avatarUrl, updatedAt: new Date() }).where(eq(users.id, me.id)).returning();
    return { user: publicUser(user!) };
  });

  app.delete("/avatar", async (req) => {
    await removeAvatar(req.user!.avatarUrl);
    const [user] = await db.update(users).set({ avatarUrl: null, updatedAt: new Date() }).where(eq(users.id, req.user!.id)).returning();
    return { user: publicUser(user!) };
  });

  async function removeAvatar(url: string | null) {
    const key = url ? storage.keyFromUrl(url) : null;
    if (key?.startsWith("avatars/")) await storage.remove("public", key).catch((err) => app.log.warn({ err }, "Avatar not removed"));
  }

  app.put("/password", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (req) => {
    const input = changePasswordSchema.parse(req.body);
    const me = req.user!;
    if (me.passwordHash) {
      if (!input.current || !(await verifyPassword(input.current, me.passwordHash))) {
        throw new HttpError(400, "Your current password isn't right.", { current: "Your current password isn't right." });
      }
    }
    await db.update(users).set({ passwordHash: await hashPassword(input.next), updatedAt: new Date() }).where(eq(users.id, me.id));
    // Other devices are signed out; this one stays signed in.
    await deleteAllSessions(db, me.id, req.sessionToken ?? undefined);
    return { ok: true };
  });

  /** Things only the browser sees, like sharing a card, counted for the admin's analytics. */
  app.post("/feature-events", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req) => {
    const input = featureEventSchema.parse(req.body);
    await track(db, input.feature, req.user!.id, input.bookId ?? null);
    return { ok: true };
  });

  app.get("/privacy", async (req) => ({ privacy: privacySchema.parse(req.user!.preferences?.privacy ?? {}), isProfilePublic: req.user!.isProfilePublic }));

  app.put("/privacy", async (req) => {
    const privacy = privacySchema.parse(req.body);
    await db
      .update(users)
      .set({ preferences: sql`${users.preferences} || ${JSON.stringify({ privacy })}::jsonb`, updatedAt: new Date() })
      .where(eq(users.id, req.user!.id));
    return { privacy };
  });

  /** Everything Folio holds about the reader, as one JSON file (DPDP Act and GDPR data access). */
  app.get("/export", { config: { rateLimit: { max: 3, timeWindow: "1 minute" } } }, async (req, reply) => {
    const id = req.user!.id;
    const [shelves, sessions, hl, bm, rv, gl, st, badges, notes, following, followers, asks, submissions, reports] = await Promise.all([
      db.select().from(userBooks).where(eq(userBooks.userId, id)),
      db.select().from(readingSessions).where(eq(readingSessions.userId, id)),
      db.select().from(highlights).where(eq(highlights.userId, id)),
      db.select().from(bookmarks).where(eq(bookmarks.userId, id)),
      db.select().from(reviews).where(eq(reviews.userId, id)),
      db.select().from(goals).where(eq(goals.userId, id)),
      db.select().from(streaks).where(eq(streaks.userId, id)),
      db.select().from(userBadges).where(eq(userBadges.userId, id)),
      db.select().from(notifications).where(eq(notifications.userId, id)),
      db.select({ userId: follows.followingId, since: follows.createdAt }).from(follows).where(eq(follows.followerId, id)),
      db.select({ userId: follows.followerId, since: follows.createdAt }).from(follows).where(eq(follows.followingId, id)),
      db.select().from(askMessages).where(eq(askMessages.userId, id)),
      db.select().from(bookSubmissions).where(eq(bookSubmissions.userId, id)),
      db.select().from(bookReports).where(eq(bookReports.userId, id)),
    ]);
    const { passwordHash: _hash, ...account } = req.user!;
    const day = new Date().toISOString().slice(0, 10);
    reply.header("content-disposition", `attachment; filename="folio-data-${day}.json"`);
    reply.header("cache-control", "no-store");
    return {
      exportedAt: new Date().toISOString(),
      account,
      shelves,
      readingSessions: sessions,
      highlights: hl,
      bookmarks: bm,
      reviews: rv,
      goals: gl,
      streak: st[0] ?? null,
      badges,
      notifications: notes,
      following,
      followers,
      askTheBook: asks,
      submissions,
      reports,
    };
  });

  /**
   * Deletes the account and everything that belongs to it. Rows cascade in the database; files
   * (photo, submitted books) are removed from storage. Reports the reader made stay, without their name.
   */
  app.delete("/", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (req, reply) => {
    const input = deleteAccountSchema.parse(req.body);
    const me = req.user!;
    if (input.confirm !== me.email) throw new HttpError(400, "Type your email address exactly to confirm.", { confirm: "This doesn't match your email." });
    if (me.passwordHash && !(input.password && (await verifyPassword(input.password, me.passwordHash)))) {
      throw new HttpError(400, "Your password isn't right.", { password: "Your password isn't right." });
    }
    if (me.role === "admin") {
      const others = await db.$count(users, and(eq(users.role, "admin"), sql`${users.id} <> ${me.id}`));
      if (others === 0) throw new HttpError(400, "You're the only admin. Make someone else an admin first.");
    }
    // Stop any Premium subscription first, so nobody is charged for an account that's gone.
    await cancelAllSubscriptions(db, app.deps.billing, me.id);
    const files = await db.select({ fileUrl: bookSubmissions.fileUrl, coverUrl: bookSubmissions.coverUrl, status: bookSubmissions.status }).from(bookSubmissions).where(eq(bookSubmissions.userId, me.id));
    await db.delete(users).where(eq(users.id, me.id));
    await removeAvatar(me.avatarUrl);
    for (const f of files) {
      if (f.status === "approved") continue; // The book is public now; its file belongs to the library.
      await storage.remove("private", f.fileUrl).catch(() => undefined);
      if (f.coverUrl) await storage.remove("private", f.coverUrl).catch(() => undefined);
    }
    reply.clearCookie("folio_session", { path: "/" });
    return { ok: true };
  });

};
