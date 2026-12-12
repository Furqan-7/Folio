/** Shapes the library endpoints return (see apps/api/src/routes/books.ts and me.ts). */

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

export type Shelf = "reading" | "want" | "finished" | "abandoned";

export interface BookPage {
  books: BookCard[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Genre {
  id: number;
  name: string;
  slug: string;
  bookCount?: number;
}

export interface Chapter {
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
  updatedAt: string;
}

export interface Review {
  id: string;
  rating: number;
  text: string | null;
  createdAt: string;
  updatedAt: string;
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
    wordCount: number;
    readingMinutes: number;
    chapterCount: number;
    publicationYear: number | null;
    translatorName: string | null;
    source: "gutenberg" | "standard_ebooks" | "submission" | "admin";
    sourceUrl: string | null;
    license: string;
    licenseUrl: string | null;
    subjects: string[];
    publishedAt: string | null;
    author: { id: string; name: string; slug: string; birthYear: number | null; deathYear: number | null };
    genres: Genre[];
    readers: number;
    rating: number | null;
    ratingCount: number;
    summaryPreview: string | null;
    /** Voices with at least one narrated chapter. Device voice works for every book. */
    narratedVoices: string[];
    /** Who submitted the book; username only if their profile is public. */
    addedBy: { name: string; username: string | null } | null;
  };
  chapters: Chapter[];
  me: { shelf: UserBook | null; review: Review | null } | null;
}

export interface PublicReview extends Review {
  user: { name: string; username: string | null; avatarUrl: string | null };
}

export interface Highlight {
  id: string;
  bookId: string;
  chapterId: string;
  start: number;
  end: number;
  color: HighlightColor;
  note: string | null;
  quote: string;
  createdAt: string;
}

export interface Bookmark {
  id: string;
  bookId: string;
  chapterId: string;
  position: number;
  excerpt: string;
  createdAt: string;
}

export interface WithBook {
  bookSlug: string;
  bookTitle: string;
  coverUrl: string | null;
  author: string;
  chapterNumber: number;
  chapterTitle: string;
}

export type HighlightColor = "grey" | "yellow" | "green" | "blue" | "pink";

export const SHELF_LABEL: Record<Shelf, string> = {
  reading: "Currently reading",
  want: "Want to read",
  finished: "Finished",
  abandoned: "Stopped reading",
};

/** Same reading speed the API uses for reading times. */
export const WORDS_PER_MINUTE = 238;
export const WORDS_PER_PAGE = 275;

export function duration(minutes: number): string {
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const pages = (words: number) => Math.max(1, Math.round(words / WORDS_PER_PAGE));

export const SOURCE_NAME: Record<BookDetail["book"]["source"], string> = {
  gutenberg: "Project Gutenberg",
  standard_ebooks: "Standard Ebooks",
  submission: "Submitted to Folio",
  admin: "Added by Folio",
};
