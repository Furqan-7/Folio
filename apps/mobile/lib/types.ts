/** Shapes the API returns (see apps/api/src/routes). Kept in step with apps/web/app/lib. */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  username: string | null;
  avatarUrl: string | null;
  plan: "free" | "premium";
  role: "reader" | "admin";
  hasPassword: boolean;
  createdAt: string;
}

export type Shelf = "reading" | "want" | "finished" | "abandoned";

export interface BookCard {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  coverUrl: string | null;
  readingMinutes: number;
  wordCount: number;
  publicationYear: number | null;
  genreIds: number[];
  author: string;
  authorSlug: string;
  readers: number;
  rating: number | null;
  ratingCount: number;
}

export interface ShelfCard extends BookCard {
  shelf: Shelf;
  progressPercent: number;
  lastChapter: number | null;
  lastMode: "read" | "listen";
  shelvedAt: string;
}

export interface Genre {
  id: number;
  name: string;
  slug: string;
  bookCount?: number;
}

export interface ChapterInfo {
  id: string;
  number: number;
  title: string;
  textUrl: string;
  wordCount: number;
}

export interface UserBook {
  shelf: Shelf;
  progressPercent: number;
  lastChapter: number | null;
  lastPosition: number | null;
  lastMode: "read" | "listen";
}

export interface BookDetail {
  book: {
    id: string;
    slug: string;
    title: string;
    subtitle: string | null;
    description: string | null;
    coverUrl: string | null;
    language: string;
    publicationYear: number | null;
    wordCount: number;
    readingMinutes: number;
    chapterCount: number;
    translatorName: string | null;
    source: "gutenberg" | "standard_ebooks" | "submission" | "admin";
    sourceUrl: string | null;
    license: string;
    licenseUrl: string | null;
    author: { id: string; name: string; slug: string; birthYear: number | null; deathYear: number | null };
    genres: Genre[];
    readers: number;
    rating: number | null;
    ratingCount: number;
    summaryPreview: string | null;
    narratedVoices: string[];
  };
  chapters: ChapterInfo[];
  me: { shelf: UserBook | null } | null;
}

export interface ListenVoice {
  id: string;
  label: string;
  tier: "free" | "premium";
  locked: boolean;
  chapters: number;
  tracks: { chapter: number; audioUrl: string; durationSec: number; timestampsUrl: string | null }[];
}

export interface ChapterText {
  chapter: { id: string; number: number; title: string; wordCount: number };
  html: string;
}

export type { Pulse, HabitStats, AppNotification } from "./habit-types";
