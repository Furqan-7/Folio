import { and, awardBadges, books, desc, eq, getStreak, goals, inArray, isNull, lt, notifications, pushTokens, readingSessions, recordHeartbeat, sql, users } from "@folio/db";
import {
  badgeById,
  downloadSettingsSchema,
  goalSchema,
  heartbeatSchema,
  isTimeZone,
  localDate,
  notificationSettingsSchema,
  onboardingSchema,
  pushTokenSchema,
  viewStreak,
} from "@folio/shared";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireUser } from "../app";
import { habitStats } from "../lib/habit";

/** Reading sessions, streak, stats, goals, badges, notifications and their settings. Mounted at /me. */
export const habitRoutes: FastifyPluginAsync = async (app) => {
  const { db } = app.deps;

  app.addHook("preHandler", async (req) => {
    await requireUser(req);
  });

  async function setPreference(userId: string, key: string, value: unknown) {
    await db
      .update(users)
      .set({ preferences: sql`${users.preferences} || ${JSON.stringify({ [key]: value })}::jsonb`, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  // ─── Sessions ───────────────────────────────────────────────────────────

  /** Apps send one of these about every 30 seconds while someone reads or listens. */
  app.post("/sessions/heartbeat", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req) => {
    const hb = heartbeatSchema.parse(req.body);
    const book = await db.query.books.findFirst({ where: and(eq(books.id, hb.bookId), eq(books.status, "published")), columns: { id: true } });
    if (!book) throw new HttpError(404, "Book not found.");
    const user = req.user!;
    const result = await recordHeartbeat(db, user, hb);
    if (!result.ok) throw new HttpError(409, "That session belongs to another account.");
    return {
      date: result.date,
      minutesToday: Math.round(result.minutesToday * 10) / 10,
      dailyGoalMinutes: user.dailyGoalMinutes,
      streak: viewStreak(result.streak, localDate(new Date(), user.timezone)),
      newBadges: result.newBadges.map((id) => {
        const b = badgeById(id)!;
        return { id, title: b.title, description: b.description };
      }),
    };
  });

  // ─── Stats and goals ────────────────────────────────────────────────────

  app.get("/stats", async (req) => habitStats(db, req.user!));

  /** The small things the header shows on every page: today's streak and unread notifications. */
  app.get("/pulse", async (req) => {
    const user = req.user!;
    const today = localDate(new Date(), user.timezone);
    const [streak, day, unread] = await Promise.all([
      getStreak(db, user.id),
      db
        .select({ minutes: sql<number>`coalesce(sum(${readingSessions.minutes}), 0)::real` })
        .from(readingSessions)
        .where(and(eq(readingSessions.userId, user.id), eq(readingSessions.localDate, today))),
      db.select({ n: sql<number>`count(*)::int` }).from(notifications).where(and(eq(notifications.userId, user.id), isNull(notifications.readAt))),
    ]);
    return {
      streak: viewStreak(streak, today),
      minutesToday: Math.round(Number(day[0]?.minutes ?? 0) * 10) / 10,
      dailyGoalMinutes: user.dailyGoalMinutes,
      unread: unread[0]?.n ?? 0,
      onboarded: user.preferences?.onboarded === true,
    };
  });

  app.put("/goal", async (req) => {
    const { year, targetBooks } = goalSchema.parse(req.body);
    await db.insert(goals).values({ userId: req.user!.id, year, targetBooks }).onConflictDoUpdate({ target: [goals.userId, goals.year], set: { targetBooks } });
    await awardBadges(db, req.user!.id, String(year), req.user!.timezone);
    return { goal: { year, target: targetBooks } };
  });

  app.delete("/goal/:year", async (req) => {
    const { year } = z.object({ year: z.coerce.number().int() }).parse(req.params);
    await db.delete(goals).where(and(eq(goals.userId, req.user!.id), eq(goals.year, year)));
    return { ok: true };
  });

  /** Daily minutes target and time zone. The time zone decides when a day starts for the streak. */
  app.put("/habits", async (req) => {
    const input = z
      .object({
        dailyGoalMinutes: z.number().int().min(1).max(600).nullable().optional(),
        timezone: z.string().refine(isTimeZone, "Unknown time zone.").optional(),
      })
      .parse(req.body);
    const [u] = await db
      .update(users)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(users.id, req.user!.id))
      .returning({ dailyGoalMinutes: users.dailyGoalMinutes, timezone: users.timezone });
    return u;
  });

  /** First run: favourite genres, daily reading time and a yearly goal. */
  app.post("/onboarding", async (req) => {
    const input = onboardingSchema.parse(req.body);
    const user = req.user!;
    const timezone = input.timezone ?? user.timezone;
    const year = Number(localDate(new Date(), timezone).slice(0, 4));
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          favouriteGenreIds: input.genreIds,
          dailyGoalMinutes: input.dailyGoalMinutes,
          timezone,
          preferences: sql`${users.preferences} || ${JSON.stringify({ onboarded: true })}::jsonb`,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));
      await tx
        .insert(goals)
        .values({ userId: user.id, year, targetBooks: input.yearlyGoal })
        .onConflictDoUpdate({ target: [goals.userId, goals.year], set: { targetBooks: input.yearlyGoal } });
    });
    return { ok: true };
  });

  // ─── Notifications ──────────────────────────────────────────────────────

  app.get("/notifications", async (req) => {
    const q = z.object({ before: z.iso.datetime().optional(), limit: z.coerce.number().int().min(1).max(100).default(30) }).parse(req.query);
    const userId = req.user!.id;
    const [rows, unread] = await Promise.all([
      db
        .select()
        .from(notifications)
        .where(and(eq(notifications.userId, userId), q.before ? lt(notifications.createdAt, new Date(q.before)) : undefined))
        .orderBy(desc(notifications.createdAt))
        .limit(q.limit),
      db.select({ n: sql<number>`count(*)::int` }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt))),
    ]);
    return { notifications: rows.map(({ dedupeKey: _d, userId: _u, ...n }) => n), unread: unread[0]?.n ?? 0 };
  });

  app.get("/notifications/unread", async (req) => {
    const [r] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, req.user!.id), isNull(notifications.readAt)));
    return { unread: r?.n ?? 0 };
  });

  /** Marks the given notifications read, or all of them. */
  app.post("/notifications/read", async (req) => {
    const { ids } = z.object({ ids: z.array(z.uuid()).max(100).optional() }).parse(req.body ?? {});
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.userId, req.user!.id), isNull(notifications.readAt), ids ? inArray(notifications.id, ids) : undefined));
    return { ok: true };
  });

  app.get("/preferences/notifications", async (req) => ({
    notifications: notificationSettingsSchema.parse(req.user!.preferences?.notifications ?? {}),
    timezone: req.user!.timezone,
  }));

  app.put("/preferences/notifications", async (req) => {
    const settings = notificationSettingsSchema.parse(req.body);
    await setPreference(req.user!.id, "notifications", settings);
    return { notifications: settings };
  });

  app.get("/preferences/downloads", async (req) => ({ downloads: downloadSettingsSchema.parse(req.user!.preferences?.downloads ?? {}) }));

  app.put("/preferences/downloads", async (req) => {
    const settings = downloadSettingsSchema.parse(req.body);
    await setPreference(req.user!.id, "downloads", settings);
    return { downloads: settings };
  });

  /** The mobile app registers its Expo push token after the reader allows notifications. */
  app.post("/push-tokens", async (req, reply) => {
    const { token, platform } = pushTokenSchema.parse(req.body);
    await db
      .insert(pushTokens)
      .values({ token, platform, userId: req.user!.id })
      .onConflictDoUpdate({ target: pushTokens.token, set: { userId: req.user!.id, platform } });
    return reply.code(201).send({ ok: true });
  });

  app.delete("/push-tokens", async (req) => {
    const { token } = z.object({ token: z.string().max(200) }).parse(req.body);
    await db.delete(pushTokens).where(and(eq(pushTokens.token, token), eq(pushTokens.userId, req.user!.id)));
    return { ok: true };
  });
};
