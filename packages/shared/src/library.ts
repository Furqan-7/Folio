import { z } from "zod";

/** Pages are estimated at this many words, for "pages read" and "under 200 pages". */
export const WORDS_PER_PAGE = 275;

/**
 * Curated collections. Each is a rule over the published library, so a collection never lists a
 * book that isn't there, and new books join on their own.
 */
export interface CollectionRule {
  slug: string;
  title: string;
  blurb: string;
  maxWords?: number;
  minWords?: number;
  genreSlug?: string;
  translated?: boolean;
  sort: "shortest" | "longest" | "popular" | "newest";
}

export const COLLECTIONS: CollectionRule[] = [
  {
    slug: "under-200-pages",
    title: "Classics under 200 pages",
    blurb: "Whole books you can finish in a few evenings.",
    maxWords: 200 * WORDS_PER_PAGE,
    sort: "popular",
  },
  {
    slug: "start-with-philosophy",
    title: "Start here with philosophy",
    blurb: "The shortest way in: philosophy books, shortest first.",
    genreSlug: "philosophy",
    sort: "shortest",
  },
  {
    slug: "in-translation",
    title: "In translation",
    blurb: "Books first written in another language, in translations that are themselves public domain.",
    translated: true,
    sort: "popular",
  },
  {
    slug: "long-reads",
    title: "Long reads for long evenings",
    blurb: "Big books to live inside for a while.",
    minWords: 150_000,
    sort: "popular",
  },
  {
    slug: "new-in-the-library",
    title: "New in the library",
    blurb: "The latest books to pass our rights check.",
    sort: "newest",
  },
];

export const collectionBySlug = (slug: string) => COLLECTIONS.find((c) => c.slug === slug);

export const LIBRARY_SORTS = ["popular", "newest", "title", "shortest", "longest", "rating"] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number];

export const LENGTH_FILTERS = {
  short: { label: "Under 3 hours", maxMinutes: 180 },
  medium: { label: "3 to 8 hours", minMinutes: 180, maxMinutes: 480 },
  long: { label: "Over 8 hours", minMinutes: 480 },
} as const;
export type LengthFilter = keyof typeof LENGTH_FILTERS;

export const librarySearchSchema = z.object({
  q: z.string().trim().max(100).optional(),
  genre: z.string().trim().max(80).optional(),
  length: z.enum(["short", "medium", "long"]).optional(),
  language: z.string().trim().min(2).max(12).optional(),
  sort: z.enum(LIBRARY_SORTS).default("popular"),
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(24),
});
export type LibrarySearch = z.infer<typeof librarySearchSchema>;

// ─── Reader ─────────────────────────────────────────────────────────────────

export const READER_THEMES = ["light", "sepia", "dark"] as const;
export const READER_FONTS = ["serif", "sans", "mono"] as const;

export const readerSettingsSchema = z.object({
  theme: z.enum(READER_THEMES).default("dark"),
  font: z.enum(READER_FONTS).default("serif"),
  /** px */
  fontSize: z.number().int().min(14).max(30).default(19),
  lineHeight: z.number().min(1.3).max(2.2).default(1.7),
  /** Column width in characters. */
  width: z.number().int().min(45).max(90).default(66),
});
export type ReaderSettings = z.infer<typeof readerSettingsSchema>;
export const DEFAULT_READER_SETTINGS: ReaderSettings = readerSettingsSchema.parse({});

export const SHELVES = ["reading", "want", "finished", "abandoned"] as const;
export type Shelf = (typeof SHELVES)[number];
export const SHELF_LABEL: Record<Shelf, string> = {
  reading: "Currently reading",
  want: "Want to read",
  finished: "Finished",
  abandoned: "Stopped reading",
};

export const progressSchema = z.object({
  bookId: z.uuid(),
  chapter: z.number().int().min(1).max(5000),
  /** Character offset in the chapter's text when reading; seconds when listening. */
  position: z.number().min(0).max(10_000_000),
  percent: z.number().min(0).max(100),
  mode: z.enum(["read", "listen"]).default("read"),
});
export type ProgressInput = z.infer<typeof progressSchema>;

export const shelfSchema = z.object({ shelf: z.enum(SHELVES) });

export const HIGHLIGHT_COLORS = ["grey", "yellow", "green", "blue", "pink"] as const;

export const highlightSchema = z
  .object({
    bookId: z.uuid(),
    chapterId: z.uuid(),
    start: z.number().int().min(0),
    end: z.number().int().min(1),
    color: z.enum(HIGHLIGHT_COLORS).default("yellow"),
    note: z.string().trim().max(5000).nullable().default(null),
    /** The highlighted words, kept so the notes page can show them without loading the chapter. */
    quote: z.string().max(3000),
  })
  .refine((h) => h.end > h.start, { message: "A highlight must cover some text.", path: ["end"] });

export const highlightUpdateSchema = z.object({
  color: z.enum(HIGHLIGHT_COLORS).optional(),
  note: z.string().trim().max(5000).nullable().optional(),
});

export const bookmarkSchema = z.object({
  bookId: z.uuid(),
  chapterId: z.uuid(),
  position: z.number().int().min(0),
  /** A few words from where the bookmark is, for the list. */
  excerpt: z.string().max(300).default(""),
});

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  text: z.string().trim().max(5000).nullable().default(null),
});

/** One word, as a reader long-presses it. */
export const dictionaryWordSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(40)
  .regex(/^[\p{L}][\p{L}'’-]*$/u, { message: "Look up one word at a time." });
