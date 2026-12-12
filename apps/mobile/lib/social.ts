/**
 * Types for the social screens (as the API returns them) and the small pure helpers they use, kept
 * here so they can be tested.
 */
import type { BookCard } from "./types";
import { hoursAndMinutes } from "./limits";

export interface PersonRef {
  name: string;
  username: string | null;
  avatarUrl: string | null;
}

export interface FeedItem {
  kind: "reading" | "finished" | "want" | "review" | "badge";
  at: string;
  user: PersonRef & { id: string };
  book: BookCard | null;
  rating: number | null;
  text: string | null;
  badge: { id: string; title: string } | null;
}

export interface LeaderRow extends PersonRef {
  rank: number;
  id: string;
  minutes: number;
  finished: number;
  you: boolean;
}

export interface Profile {
  profile: { id: string; name: string; username: string | null; avatarUrl: string | null; bio: string | null; joinedAt: string; isPublic: boolean };
  self: boolean;
  social: { followers: number; following: number; youFollow: boolean; followsYou: boolean };
  stats: {
    streak: { current: number; longest: number };
    totals: { minutesRead: number; minutesListened: number; booksFinished: number; pagesRead: number };
    badges: { id: string; title: string }[];
    badgeCount: number;
  };
  reading: (BookCard & { progressPercent: number })[];
  finished: BookCard[];
  reviews: { rating: number; text: string | null; bookSlug: string; bookTitle: string; author: string }[];
}

export interface ClubSummary {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  isPublic: boolean;
  members: number;
  book: BookCard | null;
  role?: "owner" | "member";
}

export interface ClubPost extends PersonRef {
  id: string;
  chapter: number | null;
  text: string | null;
  hidden: boolean;
  own: boolean;
  canDelete: boolean;
  createdAt: string;
}

export interface ClubDetail {
  club: { slug: string; name: string; description: string | null; isPublic: boolean; inviteCode: string | null };
  book: BookCard | null;
  me: { role: "owner" | "member"; chapter: number | null; finished: boolean } | null;
  members: (PersonRef & { role: "owner" | "member"; chapter: number | null; percent: number | null; you: boolean })[];
  posts: ClubPost[];
}

export interface ChallengeSummary {
  id: string;
  title: string;
  kind: "minutes" | "books";
  target: number;
  startsOn: string;
  endsOn: string;
  state: "upcoming" | "running" | "ended";
  daysLeft: number;
}

export interface MyChallenge extends ChallengeSummary {
  members: number;
  you: { rank: number; progress: number; done: boolean } | null;
}

export interface ChallengeDetail {
  challenge: ChallengeSummary & { club: { name: string; slug: string } | null };
  joined: boolean;
  standings: (PersonRef & { rank: number; progress: number; done: boolean; you: boolean })[];
}

/** One line for a feed item, e.g. "finished Emma" or "earned Week streak". */
export function feedLine(item: Pick<FeedItem, "kind" | "book" | "badge" | "rating">): string {
  const title = item.book?.title ?? "a book";
  switch (item.kind) {
    case "reading":
      return `started ${title}`;
    case "finished":
      return `finished ${title}`;
    case "want":
      return `wants to read ${title}`;
    case "review":
      return item.rating ? `rated ${title} ${item.rating} out of 5` : `reviewed ${title}`;
    case "badge":
      return `earned ${item.badge?.title ?? "a badge"}`;
  }
}

/** "3 min ago", "5 h ago", "2 days ago", then the date. */
export function ago(iso: string, now = Date.now()): string {
  const mins = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Progress toward a challenge's target, as words and a 0–1 share. */
export function challengeProgress(kind: ChallengeSummary["kind"], progress: number, target: number): { label: string; share: number } {
  const share = target > 0 ? Math.min(1, progress / target) : 0;
  const label = kind === "minutes" ? `${hoursAndMinutes(progress)} of ${hoursAndMinutes(target)}` : `${progress} of ${target} ${target === 1 ? "book" : "books"}`;
  return { label, share };
}

/** When a challenge runs, in words. */
export function challengeWhen(c: Pick<ChallengeSummary, "state" | "daysLeft" | "startsOn" | "endsOn">): string {
  if (c.state === "upcoming") return `Starts ${c.startsOn}`;
  if (c.state === "ended") return `Ended ${c.endsOn}`;
  return c.daysLeft === 1 ? "Last day" : `${c.daysLeft} days left`;
}

/** Initials for an avatar without a photo. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase() || "?";
}

export interface OpenChallenge {
  id: string;
  title: string;
  kind: "minutes" | "books";
  target: number;
  startsOn: string;
  endsOn: string;
  club: string;
  clubSlug: string;
}

export interface Wrapped {
  year: number;
  complete: boolean;
  name: string;
  totals: { minutes: number; minutesRead: number; minutesListened: number; pagesRead: number; daysRead: number; booksFinished: number; highlights: number; reviews: number; averageRating: number | null };
  longestStreak: { days: number; from: string | null; to: string | null };
  monthly: number[];
  bestMonth: number | null;
  bestWeekday: string | null;
  timeOfDay: { id: string; label: string; share: number } | null;
  biggestDay: { date: string; minutes: number } | null;
  topBooks: (BookCard & { minutes: number })[];
  topGenres: { name: string; slug: string; minutes: number }[];
  topAuthors: { name: string; slug: string; minutes: number }[];
  finished: (BookCard & { finishedAt: string })[];
  savedLine: { quote: string; bookTitle: string; author: string; bookId: string } | null;
  badges: { id: string; title: string }[];
  goal: { target: number; done: number } | null;
}
