import type { RightsCheck } from "@folio/shared";

export type BookStatus = "draft" | "published" | "unpublished" | "taken_down";
export type ImportStatus = "queued" | "running" | "done" | "failed";

export interface Overview {
  books: Partial<Record<BookStatus, number>>;
  imports: Partial<Record<ImportStatus, number>>;
  users: number;
}

export interface BookRow {
  id: string;
  slug: string;
  title: string;
  author: string;
  status: BookStatus;
  source: string;
  license: string;
  chapterCount: number;
  readingMinutes: number;
  coverUrl: string | null;
  publishable: boolean;
  updatedAt: string;
}

export interface Author {
  id: string;
  name: string;
  slug: string;
  bio: string | null;
  birthYear: number | null;
  deathYear: number | null;
  deathYearSource: string | null;
}

export interface Book {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  authorId: string;
  translatorName: string | null;
  translatorDeathYear: number | null;
  description: string | null;
  coverUrl: string | null;
  language: string;
  genreIds: number[];
  subjects: string[];
  wordCount: number;
  readingMinutes: number;
  chapterCount: number;
  publicationYear: number | null;
  source: string;
  sourceId: string;
  sourceUrl: string | null;
  license: string;
  licenseUrl: string | null;
  isPublicDomain: boolean;
  sourceSaysUsPublicDomain: boolean;
  rightsCheck: RightsCheck | null;
  rightsNotes: string | null;
  status: BookStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookDetail {
  book: Book;
  author: Author;
  chapters: { id: string; number: number; title: string; wordCount: number; textUrl: string }[];
}

export interface Genre {
  id: number;
  name: string;
  slug: string;
}

export interface ImportRow {
  id: string;
  source: "standard_ebooks" | "gutenberg" | "pdf";
  sourceRef: string;
  status: ImportStatus;
  error: string | null;
  bookId: string | null;
  bookTitle: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ImportJob extends Omit<ImportRow, "bookTitle"> {
  attempts?: number;
  log: { at: string; level: "info" | "warn" | "error"; message: string }[];
}

export interface AudioJobRow {
  id: string;
  bookId: string;
  bookTitle?: string;
  voiceId: string;
  status: ImportStatus;
  chaptersDone: number;
  chaptersTotal: number;
  characters: number;
  error: string | null;
  log?: { at: string; level: "info" | "warn" | "error"; message: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface AudioCoverage {
  chapters: number;
  voices: { id: string; label: string; provider: string; accent: string; gender: string; tier: "basic" | "premium"; chapters: number; seconds: number }[];
  jobs: AudioJobRow[];
}

export type ReviewStatus = "draft" | "in_review" | "published" | "rejected";

export interface AiJobRow {
  id: string;
  bookId: string;
  bookTitle?: string;
  kind: "summaries" | "index" | "summary_audio";
  status: ImportStatus;
  stepsDone: number;
  stepsTotal: number;
  inputTokens: number;
  outputTokens: number;
  error: string | null;
  log?: { at: string; level: "info" | "warn" | "error"; message: string }[];
  createdAt: string;
}

export interface BookAi {
  summaries: {
    id: string;
    length: "short" | "long" | "chapter";
    status: ReviewStatus;
    words: number;
    copied: number;
    audioUrl: string | null;
    chapterNumber: number | null;
    chapterTitle: string | null;
    updatedAt: string;
  }[];
  insights: { id: string; kind: "takeaways" | "companion"; status: ReviewStatus; items: number; copied: number; updatedAt: string }[];
  index: { passages: number; models: string[] };
  jobs: AiJobRow[];
}

export interface ReviewQueue {
  summaries: { id: string; bookId: string; bookTitle: string; length: "short" | "long" | "chapter"; chapterNumber: number | null; status: ReviewStatus; copied: number; updatedAt: string }[];
  insights: { id: string; bookId: string; bookTitle: string; kind: "takeaways" | "companion"; status: ReviewStatus; copied: number; updatedAt: string }[];
}

export interface SummaryDetail {
  summary: {
    id: string;
    bookId: string;
    length: "short" | "long" | "chapter";
    text: string;
    status: ReviewStatus;
    copiedRuns: string[];
    audioUrl: string | null;
    updatedAt: string;
  };
  bookTitle: string;
  bookSlug: string;
  chapterNumber: number | null;
  chapterTitle: string | null;
}

export interface InsightDetail {
  insight: { id: string; bookId: string; kind: "takeaways" | "companion"; data: unknown; status: ReviewStatus; copiedRuns: string[]; updatedAt: string };
  bookTitle: string;
  bookSlug: string;
  chapters: number;
}
