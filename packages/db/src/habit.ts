import {
  BADGES,
  CHARS_PER_WORD,
  emptyStreak,
  localDate,
  MAX_HEARTBEAT_SECONDS,
  recordActiveDay,
  STREAK_DAY_MINUTES,
  WORDS_PER_PAGE,
  type BadgeMetrics,
  type Heartbeat,
  type NotificationKind,
  type StreakState,
} from "@folio/shared";
import { and, count, countDistinct, eq, gte, lt, sql } from "drizzle-orm";
import type { Db } from "./index";
import { goals, highlights, notifications, readingSessions, streaks, userBadges, userBooks, type Notification } from "./schema";

/**
 * Habit bookkeeping shared by the API (heartbeats, shelves) and the worker (reminders): sessions,
 * the streak, badges and in-app notifications.
 */

export async function getStreak(db: Db, userId: string): Promise<StreakState> {
  const row = await db.query.streaks.findFirst({ where: eq(streaks.userId, userId) });
  if (!row) return emptyStreak();
  return { current: row.current, longest: row.longest, lastActiveDate: row.lastActiveDate, freezesLeft: row.freezesLeft, frozenDates: row.frozenDates };
}

async function saveStreak(db: Db, userId: string, s: StreakState) {
  const values = { current: s.current, longest: s.longest, lastActiveDate: s.lastActiveDate, freezesLeft: s.freezesLeft, frozenDates: s.frozenDates };
  await db.insert(streaks).values({ userId, ...values }).onConflictDoUpdate({ target: streaks.userId, set: values });
}

export interface HeartbeatResult {
  /** false when the session id belongs to someone else. */
  ok: boolean;
  date: string;
  minutesToday: number;
  streak: StreakState;
  newBadges: string[];
}

/**
 * Adds a heartbeat to its session (creating it on the first beat), then counts the day towards the
 * streak once it has enough minutes, and checks for new badges.
 */
export async function recordHeartbeat(db: Db, user: { id: string; timezone: string }, hb: Heartbeat, now = new Date()): Promise<HeartbeatResult> {
  const seconds = Math.min(hb.seconds, MAX_HEARTBEAT_SECONDS);
  const minutes = seconds / 60;
  const pages = hb.mode === "read" ? hb.chars / CHARS_PER_WORD / WORDS_PER_PAGE : 0;
  // Late heartbeats (sent after being offline) keep their own time, within the last week.
  let at = hb.at ? new Date(hb.at) : now;
  if (at > now || now.getTime() - at.getTime() > 7 * 86_400_000) at = now;
  const date = localDate(at, user.timezone);

  const [row] = await db
    .insert(readingSessions)
    .values({ id: hb.sessionId, userId: user.id, bookId: hb.bookId, mode: hb.mode, startedAt: at, endedAt: at, minutes, pages, localDate: date })
    .onConflictDoUpdate({
      target: readingSessions.id,
      set: {
        minutes: sql`${readingSessions.minutes} + ${minutes}`,
        pages: sql`${readingSessions.pages} + ${pages}`,
        endedAt: sql`greatest(${readingSessions.endedAt}, ${at.toISOString()}::timestamptz)`,
      },
      setWhere: eq(readingSessions.userId, user.id),
    })
    .returning({ localDate: readingSessions.localDate });
  const streak0 = await getStreak(db, user.id);
  if (!row) return { ok: false, date, minutesToday: 0, streak: streak0, newBadges: [] };

  const [day] = await db
    .select({ minutes: sql<number>`coalesce(sum(${readingSessions.minutes}), 0)::real` })
    .from(readingSessions)
    .where(and(eq(readingSessions.userId, user.id), eq(readingSessions.localDate, row.localDate)));
  const minutesToday = Number(day?.minutes ?? 0);

  let streak = streak0;
  let checkBadges = Math.floor((minutesToday - minutes) / 10) !== Math.floor(minutesToday / 10);
  if (minutesToday >= STREAK_DAY_MINUTES) {
    streak = recordActiveDay(streak0, row.localDate);
    if (streak !== streak0) {
      await saveStreak(db, user.id, streak);
      checkBadges = true;
    }
  }
  const newBadges = checkBadges ? await awardBadges(db, user.id, localDate(now, user.timezone).slice(0, 4)) : [];
  return { ok: true, date: row.localDate, minutesToday, streak, newBadges };
}

/** Books moved to "finished" between two instants. */
export async function booksFinishedBetween(db: Db, userId: string, from: Date, to: Date) {
  const [r] = await db
    .select({ n: count() })
    .from(userBooks)
    .where(and(eq(userBooks.userId, userId), eq(userBooks.shelf, "finished"), gte(userBooks.finishedAt, from), lt(userBooks.finishedAt, to)));
  return r?.n ?? 0;
}

/** Start of a calendar year in a time zone, as an instant. */
export function yearStart(year: number, timeZone: string): Date {
  // Find the UTC instant whose local date is Jan 1: try offsets from -14h to +14h.
  const guess = Date.UTC(year, 0, 1);
  for (let h = -14; h <= 14; h++) {
    const t = new Date(guess - h * 3_600_000);
    if (localDate(t, timeZone) === `${year}-01-01` && localDate(new Date(t.getTime() - 3_600_000), timeZone) !== `${year}-01-01`) return t;
  }
  return new Date(guess);
}

export async function badgeMetrics(db: Db, userId: string, year: string, timeZone = "Asia/Kolkata"): Promise<BadgeMetrics> {
  const y = Number(year);
  const [days, mins, finished, hl, goal, streak, finishedThisYear] = await Promise.all([
    db.select({ n: countDistinct(readingSessions.localDate) }).from(readingSessions).where(eq(readingSessions.userId, userId)),
    db
      .select({ mode: readingSessions.mode, minutes: sql<number>`coalesce(sum(${readingSessions.minutes}), 0)::real` })
      .from(readingSessions)
      .where(eq(readingSessions.userId, userId))
      .groupBy(readingSessions.mode),
    db.select({ n: count() }).from(userBooks).where(and(eq(userBooks.userId, userId), eq(userBooks.shelf, "finished"))),
    db.select({ n: count() }).from(highlights).where(eq(highlights.userId, userId)),
    db.query.goals.findFirst({ where: and(eq(goals.userId, userId), eq(goals.year, y)) }),
    getStreak(db, userId),
    booksFinishedBetween(db, userId, yearStart(y, timeZone), yearStart(y + 1, timeZone)),
  ]);
  const byMode = Object.fromEntries(mins.map((m) => [m.mode, Number(m.minutes)]));
  return {
    activeDays: days[0]?.n ?? 0,
    longestStreak: streak.longest,
    booksFinished: finished[0]?.n ?? 0,
    minutesListened: byMode.listen ?? 0,
    minutesRead: byMode.read ?? 0,
    highlights: hl[0]?.n ?? 0,
    goalMet: !!goal && finishedThisYear >= goal.targetBooks,
  };
}

/** Gives any badges now earned and not yet held, each with a notification. Returns their ids. */
export async function awardBadges(db: Db, userId: string, year: string, timeZone?: string): Promise<string[]> {
  const [metrics, held] = await Promise.all([badgeMetrics(db, userId, year, timeZone), db.select({ id: userBadges.badgeId }).from(userBadges).where(eq(userBadges.userId, userId))]);
  const have = new Set(held.map((h) => h.id));
  const fresh = BADGES.filter((b) => !have.has(b.id) && b.earned(metrics));
  if (!fresh.length) return [];
  const inserted = await db
    .insert(userBadges)
    .values(fresh.map((b) => ({ userId, badgeId: b.id })))
    .onConflictDoNothing()
    .returning({ id: userBadges.badgeId });
  for (const { id } of inserted) {
    const b = fresh.find((f) => f.id === id)!;
    await notify(db, { userId, kind: "badge", title: `Badge earned: ${b.title}`, body: b.description, url: "/me/profile", dedupeKey: `badge:${b.id}` });
  }
  return inserted.map((i) => i.id);
}

export interface NewNotification {
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  url?: string | null;
  /** Same key for the same user: only the first is kept. */
  dedupeKey?: string | null;
}

/** Adds an in-app notification. Returns null if one with the same dedupe key already exists. */
export async function notify(db: Db, n: NewNotification): Promise<Notification | null> {
  const [row] = await db
    .insert(notifications)
    .values({ userId: n.userId, kind: n.kind, title: n.title, body: n.body, url: n.url ?? null, dedupeKey: n.dedupeKey ?? null })
    .onConflictDoNothing()
    .returning();
  return row ?? null;
}
