import { z } from "zod";

/**
 * Habit features: reading sessions, the streak and its freezes, goals, badges and reminders.
 * Every rule here is used by the API, the worker, the web app and the mobile app, so the numbers a
 * reader is shown are the numbers the product counts with.
 */

// ─── Sessions ───────────────────────────────────────────────────────────────

/** Apps send a heartbeat about this often while someone is reading or listening. */
export const HEARTBEAT_SECONDS = 30;
/** One heartbeat never adds more than this, so a stuck tab or a replayed request can't inflate time. */
export const MAX_HEARTBEAT_SECONDS = 120;
/** A reading tab counts as active only if the reader scrolled, tapped or pressed a key this recently. */
export const IDLE_AFTER_SECONDS = 120;
/** Average characters per English word including the space, to turn text read into words. Pages use WORDS_PER_PAGE from ./library. */
export const CHARS_PER_WORD = 6;

export const heartbeatSchema = z.object({
  /** Made by the app when a session starts, so retried heartbeats add to the same session. */
  sessionId: z.uuid(),
  bookId: z.uuid(),
  mode: z.enum(["read", "listen"]),
  /** Active seconds since the last heartbeat. */
  seconds: z.number().min(0).max(MAX_HEARTBEAT_SECONDS * 10),
  /** Characters newly read since the last heartbeat (reading only). */
  chars: z.number().int().min(0).max(200_000).default(0),
  /** When these seconds happened, for heartbeats sent late after being offline. Defaults to now. */
  at: z.iso.datetime().optional(),
});
export type Heartbeat = z.infer<typeof heartbeatSchema>;

// ─── Dates ──────────────────────────────────────────────────────────────────

/** The calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function localDate(at: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Hours and minutes (0–23, 0–59) of an instant in a time zone. */
export function localTime(at: Date, timeZone: string): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  return { hour: Number(parts.find((p) => p.type === "hour")!.value), minute: Number(parts.find((p) => p.type === "minute")!.value) };
}

const dayNumber = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
export const addDays = (d: string, n: number) => new Date((dayNumber(d) + n) * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);

export function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// ─── Streak ─────────────────────────────────────────────────────────────────

/** A day counts towards the streak after this many minutes of reading or listening. */
export const STREAK_DAY_MINUTES = 1;
/** New readers start with one freeze. */
export const STARTING_FREEZES = 1;
/** Every this many days in a row earns another freeze… */
export const FREEZE_EVERY_DAYS = 7;
/** …up to this many held at once. */
export const MAX_FREEZES = 2;

export interface StreakState {
  current: number;
  longest: number;
  lastActiveDate: string | null;
  freezesLeft: number;
  /** Days a freeze covered, for the heatmap. */
  frozenDates: string[];
}

export const emptyStreak = (): StreakState => ({ current: 0, longest: 0, lastActiveDate: null, freezesLeft: STARTING_FREEZES, frozenDates: [] });

/**
 * Records that `today` became an active day. Missed days in between are covered by freezes, one
 * each, if there are enough; otherwise the streak starts again at 1. Freezes never add to the count.
 */
export function recordActiveDay(s: StreakState, today: string): StreakState {
  if (s.lastActiveDate === today) return s;
  if (s.lastActiveDate && daysBetween(s.lastActiveDate, today) < 0) return s; // a late heartbeat for an older day
  const next = { ...s, frozenDates: [...s.frozenDates] };
  const missed = s.lastActiveDate ? daysBetween(s.lastActiveDate, today) - 1 : 0;
  if (!s.lastActiveDate || s.current === 0) next.current = 1;
  else if (missed === 0) next.current = s.current + 1;
  else if (missed <= s.freezesLeft) {
    next.freezesLeft = s.freezesLeft - missed;
    for (let i = 1; i <= missed; i++) next.frozenDates.push(addDays(s.lastActiveDate, i));
    next.current = s.current + 1;
  } else next.current = 1;
  if (next.current > 1 && next.current % FREEZE_EVERY_DAYS === 0 && next.freezesLeft < MAX_FREEZES) next.freezesLeft += 1;
  next.longest = Math.max(next.longest, next.current);
  next.lastActiveDate = today;
  next.frozenDates = next.frozenDates.slice(-400);
  return next;
}

export interface StreakView {
  /** The streak as it stands today: 0 once it can no longer be saved. */
  current: number;
  longest: number;
  freezesLeft: number;
  doneToday: boolean;
  /** Still alive, but today needs reading (or freezes will be spent) to keep it. */
  atRisk: boolean;
  /** Freezes that will be used for days already missed, if the reader comes back today. */
  freezesNeeded: number;
  frozenDates: string[];
}

export function viewStreak(s: StreakState, today: string): StreakView {
  const base = { longest: s.longest, freezesLeft: s.freezesLeft, frozenDates: s.frozenDates };
  if (!s.lastActiveDate || s.current === 0) return { ...base, current: 0, doneToday: false, atRisk: false, freezesNeeded: 0 };
  const gap = daysBetween(s.lastActiveDate, today);
  if (gap <= 0) return { ...base, current: s.current, doneToday: true, atRisk: false, freezesNeeded: 0 };
  const missed = gap - 1;
  if (missed <= s.freezesLeft) return { ...base, current: s.current, doneToday: false, atRisk: true, freezesNeeded: missed };
  return { ...base, current: 0, doneToday: false, atRisk: false, freezesNeeded: 0 };
}

// ─── Goals ──────────────────────────────────────────────────────────────────

export const goalSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  targetBooks: z.number().int().min(1, "Aim for at least one book.").max(366, "That's more than a book a day."),
});

export const DAILY_MINUTES_CHOICES = [5, 10, 15, 30, 60] as const;

export const onboardingSchema = z.object({
  genreIds: z.array(z.number().int()).max(20),
  dailyGoalMinutes: z.number().int().min(1).max(600),
  yearlyGoal: z.number().int().min(1).max(366),
  timezone: z.string().refine(isTimeZone, "Unknown time zone.").optional(),
});

// ─── Badges ─────────────────────────────────────────────────────────────────

export interface BadgeMetrics {
  activeDays: number;
  longestStreak: number;
  booksFinished: number;
  minutesListened: number;
  minutesRead: number;
  highlights: number;
  goalMet: boolean;
}

export interface BadgeInfo {
  id: string;
  title: string;
  description: string;
  earned: (m: BadgeMetrics) => boolean;
}

export const BADGES: BadgeInfo[] = [
  { id: "first-day", title: "First page", description: "Read or listened for the first time.", earned: (m) => m.activeDays >= 1 },
  { id: "streak-7", title: "One week", description: "Read 7 days in a row.", earned: (m) => m.longestStreak >= 7 },
  { id: "streak-30", title: "One month", description: "Read 30 days in a row.", earned: (m) => m.longestStreak >= 30 },
  { id: "streak-100", title: "Hundred days", description: "Read 100 days in a row.", earned: (m) => m.longestStreak >= 100 },
  { id: "streak-365", title: "A whole year", description: "Read 365 days in a row.", earned: (m) => m.longestStreak >= 365 },
  { id: "books-1", title: "The end", description: "Finished a book.", earned: (m) => m.booksFinished >= 1 },
  { id: "books-5", title: "Five books", description: "Finished 5 books.", earned: (m) => m.booksFinished >= 5 },
  { id: "books-10", title: "Ten books", description: "Finished 10 books.", earned: (m) => m.booksFinished >= 10 },
  { id: "books-25", title: "Twenty-five books", description: "Finished 25 books.", earned: (m) => m.booksFinished >= 25 },
  { id: "listen-10h", title: "All ears", description: "Listened for 10 hours.", earned: (m) => m.minutesListened >= 600 },
  { id: "read-10h", title: "Deep reader", description: "Read for 10 hours.", earned: (m) => m.minutesRead >= 600 },
  { id: "highlights-10", title: "Underliner", description: "Made 10 highlights.", earned: (m) => m.highlights >= 10 },
  { id: "goal-met", title: "Goal reached", description: "Hit your yearly reading goal.", earned: (m) => m.goalMet },
];

export const badgeById = (id: string) => BADGES.find((b) => b.id === id);

// ─── Notifications ──────────────────────────────────────────────────────────

export const NOTIFICATION_KINDS = ["reminder", "streak_risk", "new_book", "badge", "goal", "system", "follow", "club", "challenge", "submission", "billing"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Local time the streak-at-risk reminder goes out, if today has no reading yet. */
export const STREAK_RISK_HOUR = 20;

export const notificationSettingsSchema = z.object({
  /** "HH:MM" in the reader's time zone, or null for no daily reminder. */
  reminderTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 20:30.")
    .nullable()
    .default("20:00"),
  streakAlerts: z.boolean().default(true),
  newBookAlerts: z.boolean().default(true),
  /** Also send reminders and alerts by email. Account emails (sign in, receipts) are always sent. */
  email: z.boolean().default(false),
  /** Push to the mobile app. */
  push: z.boolean().default(true),
});
export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;

export const pushTokenSchema = z.object({
  token: z.string().regex(/^(Exponent|Expo)PushToken\[[\w-]+\]$/, "Not an Expo push token."),
  platform: z.enum(["ios", "android"]),
});

// ─── Downloads ──────────────────────────────────────────────────────────────

export const downloadSettingsSchema = z.object({
  wifiOnly: z.boolean().default(true),
  /** Also download narration for a book, in the reader's default voice. */
  includeAudio: z.boolean().default(false),
});
export type DownloadSettings = z.infer<typeof downloadSettingsSchema>;
