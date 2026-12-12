/** Shapes the habit endpoints return, the same as apps/web/app/lib/habit.ts. */
import type { NotificationKind, StreakView } from "@folio/shared";

/** Shapes the habit endpoints return. */

export interface Pulse {
  streak: StreakView;
  minutesToday: number;
  dailyGoalMinutes: number | null;
  unread: number;
  onboarded: boolean;
}

export interface HabitStats {
  today: string;
  timezone: string;
  heatmap: { from: string; to: string; days: { date: string; read: number; listen: number }[] };
  streak: StreakView;
  daily: { minutes: number; goal: number | null };
  totals: { minutesRead: number; minutesListened: number; pagesRead: number; wordsPerPage: number; booksFinished: number };
  goal: { year: number; target: number | null; done: number };
  favouriteGenres: { id: number; name: string; slug: string; minutes: number }[];
  recentlyFinished: { id: string; slug: string; title: string; finishedAt: string | null }[];
  badges: { id: string; title: string; description: string; earnedAt: string | null }[];
}

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  url: string | null;
  readAt: string | null;
  createdAt: string;
}
