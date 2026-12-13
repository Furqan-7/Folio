import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";
import type { AiJobKind, InsightKind, PdfImportDetails, PdfImportReport, RightsCheck, SubmissionChecks } from "@folio/shared";

/*
 * The 14 core tables from the spec, the two submission tables, and the tables auth and the import
 * pipeline need (oauth_accounts, sessions, auth_tokens, genres, import_jobs).
 * Column names are snake_case in the database (drizzle `casing: "snake_case"`).
 */

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// ─── Enums ──────────────────────────────────────────────────────────────────

export const planEnum = pgEnum("plan", ["free", "premium"]);
export const roleEnum = pgEnum("role", ["reader", "admin"]);
export const authTokenTypeEnum = pgEnum("auth_token_type", ["verify_email", "reset_password"]);
export const bookSourceEnum = pgEnum("book_source", [
  "standard_ebooks",
  "gutenberg",
  "wikisource",
  "open_license",
  "author",
  "submission",
  "pdf",
]);
export const bookStatusEnum = pgEnum("book_status", ["draft", "published", "unpublished", "taken_down"]);
export const summaryLengthEnum = pgEnum("summary_length", ["short", "long", "chapter"]);
export const reviewStatusEnum = pgEnum("review_status", ["draft", "in_review", "published", "rejected"]);
export const shelfEnum = pgEnum("shelf", ["reading", "want", "finished", "abandoned"]);
export const modeEnum = pgEnum("reading_mode", ["read", "listen"]);
export const importStatusEnum = pgEnum("import_status", ["queued", "running", "done", "failed"]);
export const rightsTypeEnum = pgEnum("rights_type", ["author", "public_domain", "open_license"]);
export const submissionStatusEnum = pgEnum("submission_status", [
  "submitted",
  "checking",
  "in_review",
  "changes_requested",
  "approved",
  "rejected",
]);
export const reportStatusEnum = pgEnum("report_status", ["open", "actioned", "dismissed"]);

// ─── Accounts ───────────────────────────────────────────────────────────────

export const users = pgTable(
  "users",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    /** Always stored lower-case. */
    email: text().notNull(),
    emailVerifiedAt: timestamp({ withTimezone: true }),
    /** null for Google-only accounts. scrypt hash. */
    passwordHash: text(),
    username: text(),
    avatarUrl: text(),
    bio: text(),
    plan: planEnum().notNull().default("free"),
    role: roleEnum().notNull().default("reader"),
    timezone: text().notNull().default("Asia/Kolkata"),
    favouriteGenreIds: integer().array().notNull().default(sql`'{}'::integer[]`),
    dailyGoalMinutes: smallint(),
    isProfilePublic: boolean().notNull().default(false),
    /** Reader, audio and notification settings. Shapes live in @folio/shared. */
    preferences: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_key").on(t.email), uniqueIndex("users_username_key").on(sql`lower(${t.username})`)],
);

export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text().notNull(),
    providerAccountId: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] }), index().on(t.userId)],
);

/** A signed-in device. The cookie or bearer token holds a random value; only its SHA-256 is stored. */
export const sessions = pgTable(
  "sessions",
  {
    idHash: text().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userAgent: text(),
    createdAt: createdAt(),
    lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index().on(t.userId)],
);

/** One-time tokens for email verification and password reset. Only the SHA-256 is stored. */
export const authTokens = pgTable(
  "auth_tokens",
  {
    tokenHash: text().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: authTokenTypeEnum().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    usedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId, t.type)],
);

// ─── Library ────────────────────────────────────────────────────────────────

export const authors = pgTable(
  "authors",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    slug: text().notNull(),
    bio: text(),
    birthYear: smallint(),
    deathYear: smallint(),
    /** Where the death year came from (source metadata, Open Library, admin). */
    deathYearSource: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("authors_slug_key").on(t.slug)],
);

export const genres = pgTable(
  "genres",
  {
    id: serial().primaryKey(),
    name: text().notNull(),
    slug: text().notNull(),
  },
  (t) => [uniqueIndex("genres_slug_key").on(t.slug)],
);

export const books = pgTable(
  "books",
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: text().notNull(),
    title: text().notNull(),
    subtitle: text(),
    authorId: uuid()
      .notNull()
      .references(() => authors.id),
    translatorName: text(),
    translatorDeathYear: smallint(),
    description: text(),
    coverUrl: text(),
    language: text().notNull().default("en"),
    genreIds: integer().array().notNull().default(sql`'{}'::integer[]`),
    /** Subjects as the source lists them, kept for search and later genre mapping. */
    subjects: text().array().notNull().default(sql`'{}'::text[]`),
    wordCount: integer().notNull().default(0),
    readingMinutes: integer().notNull().default(0),
    chapterCount: smallint().notNull().default(0),
    publicationYear: smallint(),
    source: bookSourceEnum().notNull(),
    /** The source's own id (Gutenberg ebook number, Standard Ebooks path). */
    sourceId: text().notNull(),
    sourceUrl: text(),
    /** SPDX-style id, e.g. "CC0-1.0", or "public-domain". Required: every book records its license. */
    license: text().notNull(),
    licenseUrl: text(),
    isPublicDomain: boolean().notNull().default(false),
    /** The source vouches the text is public domain in the US (Standard Ebooks; Gutenberg rights field). */
    sourceSaysUsPublicDomain: boolean().notNull().default(false),
    rightsCheck: jsonb().$type<RightsCheck>(),
    rightsNotes: text(),
    /** Private storage key of the original file. */
    originalFileKey: text(),
    status: bookStatusEnum().notNull().default("draft"),
    publishedAt: timestamp({ withTimezone: true }),
    /** Set for books that came in through a user submission ("Added by"). */
    addedByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("books_slug_key").on(t.slug),
    uniqueIndex("books_source_key").on(t.source, t.sourceId),
    index().on(t.authorId),
    index().on(t.status),
    index("books_genre_ids_idx").using("gin", t.genreIds),
  ],
);

export const chapters = pgTable(
  "chapters",
  {
    id: uuid().primaryKey().defaultRandom(),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    number: smallint().notNull(),
    title: text().notNull(),
    /** Public URL of the chapter's sanitized HTML. */
    textUrl: text().notNull(),
    wordCount: integer().notNull().default(0),
  },
  (t) => [uniqueIndex("chapters_book_number_key").on(t.bookId, t.number)],
);

export const audioTracks = pgTable(
  "audio_tracks",
  {
    id: uuid().primaryKey().defaultRandom(),
    chapterId: uuid()
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    voiceId: text().notNull(),
    audioUrl: text().notNull(),
    durationSec: real().notNull(),
    /** Sentence timings for read-along highlighting. */
    timestampsUrl: text(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("audio_tracks_chapter_voice_key").on(t.chapterId, t.voiceId)],
);

export const summaries = pgTable(
  "summaries",
  {
    id: uuid().primaryKey().defaultRandom(),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    /** Set only for chapter summaries. */
    chapterId: uuid().references(() => chapters.id, { onDelete: "cascade" }),
    length: summaryLengthEnum().notNull(),
    text: text().notNull(),
    audioUrl: text(),
    status: reviewStatusEnum().notNull().default("draft"),
    reviewedByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    /** Runs of words the draft shares with the book, found by the copying check. */
    copiedRuns: jsonb().$type<string[]>().notNull().default([]),
    audioDurationSec: real(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.bookId, t.length)],
);

/** Key takeaways and the character and place list, one row per kind and version. Reviewed like summaries. */
export const bookInsights = pgTable(
  "book_insights",
  {
    id: uuid().primaryKey().defaultRandom(),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    kind: text().$type<InsightKind>().notNull(),
    data: jsonb().$type<unknown[]>().notNull(),
    status: reviewStatusEnum().notNull().default("draft"),
    reviewedByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    copiedRuns: jsonb().$type<string[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.bookId, t.kind)],
);

/** Passages of a book with their embeddings: the index "Ask the book" searches. */
export const bookChunks = pgTable(
  "book_chunks",
  {
    id: uuid().primaryKey().defaultRandom(),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    chapterId: uuid()
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    chapterNumber: smallint().notNull(),
    /** Character offsets into the chapter's text, as the reader counts them. */
    start: integer().notNull(),
    end: integer().notNull(),
    text: text().notNull(),
    embedding: vector({ dimensions: 1024 }).notNull(),
    model: text().notNull(),
  },
  (t) => [
    index().on(t.bookId, t.chapterNumber),
    index("book_chunks_embedding_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
  ],
);

/** Questions to the book and their answers. */
export const askMessages = pgTable(
  "ask_messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    kind: text().$type<"ask" | "explain">().notNull().default("ask"),
    question: text().notNull(),
    answer: text().notNull(),
    sources: jsonb().$type<{ chapter: number; chapterTitle: string; start: number; end: number; excerpt: string }[]>().notNull().default([]),
    upToChapter: smallint().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId, t.bookId, t.createdAt), index().on(t.userId, t.createdAt)],
);

// ─── Reading activity ───────────────────────────────────────────────────────

export const userBooks = pgTable(
  "user_books",
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    shelf: shelfEnum().notNull().default("reading"),
    progressPercent: real().notNull().default(0),
    lastChapter: smallint(),
    /** Position inside the chapter: character offset when reading, seconds when listening. */
    lastPosition: real(),
    lastMode: modeEnum().notNull().default("read"),
    /** When the book was moved to "finished". Goals count books finished in a year by this. */
    finishedAt: timestamp({ withTimezone: true }),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.bookId] }),
    index().on(t.userId, t.shelf),
    check("user_books_progress_range", sql`${t.progressPercent} between 0 and 100`),
  ],
);

export const readingSessions = pgTable(
  "reading_sessions",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    mode: modeEnum().notNull(),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    endedAt: timestamp({ withTimezone: true }).notNull(),
    minutes: real().notNull(),
    pages: real().notNull().default(0),
    /** The reader's calendar date when the session started, in their time zone. The streak counts these. */
    localDate: date().notNull(),
  },
  (t) => [index().on(t.userId, t.startedAt), index().on(t.userId, t.localDate)],
);

export const streaks = pgTable("streaks", {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  current: integer().notNull().default(0),
  longest: integer().notNull().default(0),
  lastActiveDate: date(),
  freezesLeft: smallint().notNull().default(1),
  /** Days a freeze covered (YYYY-MM-DD), shown on the heatmap. */
  frozenDates: jsonb().$type<string[]>().notNull().default([]),
});

export const notificationKindEnum = pgEnum("notification_kind", [
  "reminder",
  "streak_risk",
  "new_book",
  "badge",
  "goal",
  "system",
  "follow",
  "club",
  "challenge",
  "submission",
  "billing",
]);

/** A badge a reader has earned. Badge definitions live in @folio/shared. */
export const userBadges = pgTable(
  "user_badges",
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    badgeId: text().notNull(),
    earnedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.badgeId] })],
);

/** In-app notifications. `dedupeKey` stops the same reminder going out twice. */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: notificationKindEnum().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    url: text(),
    dedupeKey: text(),
    readAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId, t.createdAt), uniqueIndex("notifications_dedupe_key").on(t.userId, t.dedupeKey)],
);

/** Expo push tokens for the mobile app, one per installed device. */
export const pushTokens = pgTable(
  "push_tokens",
  {
    token: text().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    platform: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId)],
);

export const highlights = pgTable(
  "highlights",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    chapterId: uuid()
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    start: integer().notNull(),
    end: integer().notNull(),
    color: text().notNull().default("grey"),
    note: text(),
    /** The highlighted words, so lists can show them without loading the chapter. */
    quote: text().notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId, t.bookId)],
);

export const bookmarks = pgTable(
  "bookmarks",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    chapterId: uuid()
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    excerpt: text().notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId, t.bookId)],
);

export const reviews = pgTable(
  "reviews",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    rating: smallint().notNull(),
    text: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("reviews_user_book_key").on(t.userId, t.bookId), check("reviews_rating_range", sql`${t.rating} between 1 and 5`)],
);

export const follows = pgTable(
  "follows",
  {
    followerId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    followingId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.followerId, t.followingId] }),
    index().on(t.followingId),
    check("follows_not_self", sql`${t.followerId} <> ${t.followingId}`),
  ],
);

export const goals = pgTable(
  "goals",
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    year: smallint().notNull(),
    targetBooks: smallint().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.year] })],
);

/** Dictionary lookups, cached so each word is fetched from the source once. */
export const dictionaryEntries = pgTable("dictionary_entries", {
  word: text().primaryKey(),
  /** null when the source has no entry for the word. */
  entry: jsonb().$type<Record<string, unknown> | null>(),
  source: text().notNull(),
  fetchedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// ─── Submissions and reports ────────────────────────────────────────────────

export const bookSubmissions = pgTable(
  "book_submissions",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Private storage key. Never public. */
    fileUrl: text().notNull(),
    fileType: text().$type<"epub" | "pdf">().notNull().default("epub"),
    fileName: text(),
    fileSize: integer().notNull().default(0),
    /** sha256 of the file, to spot the same file sent twice. */
    fileHash: text(),
    title: text().notNull(),
    author: text().notNull(),
    language: text().notNull().default("en"),
    genreIds: integer().array().notNull().default(sql`'{}'::integer[]`),
    description: text(),
    isbn: text(),
    /** Private storage key of the cover the uploader sent, if any. Made public only on approval. */
    coverUrl: text(),
    rightsType: rightsTypeEnum().notNull(),
    rightsDetails: jsonb().notNull().$type<Record<string, unknown>>(),
    status: submissionStatusEnum().notNull().default("submitted"),
    checkResults: jsonb().$type<SubmissionChecks>(),
    reviewerId: uuid().references(() => users.id, { onDelete: "set null" }),
    rejectReason: text(),
    /** What the reviewer asked the uploader to change. */
    reviewNote: text(),
    reviewedAt: timestamp({ withTimezone: true }),
    /** Why importing an approved submission failed, so an admin can retry it. */
    importError: text(),
    bookId: uuid().references(() => books.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId), index().on(t.status)],
);

export const bookReports = pgTable(
  "book_reports",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** null when reported by someone without an account (rights holders). */
    userId: uuid().references(() => users.id, { onDelete: "set null" }),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    reason: text().notNull(),
    details: text(),
    contactEmail: text(),
    status: reportStatusEnum().notNull().default("open"),
    reviewerId: uuid().references(() => users.id, { onDelete: "set null" }),
    resolution: text(),
    resolvedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.status), index().on(t.bookId)],
);

// ─── Operations ─────────────────────────────────────────────────────────────

export interface ImportLogEntry {
  at: string;
  level: "info" | "warn" | "error";
  message: string;
}

/** One request to generate a book's audio in one voice. Chapters already done are skipped on retry. */
export const audioJobs = pgTable(
  "audio_jobs",
  {
    id: uuid().primaryKey().defaultRandom(),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    voiceId: text().notNull(),
    status: importStatusEnum().notNull().default("queued"),
    chaptersDone: smallint().notNull().default(0),
    chaptersTotal: smallint().notNull().default(0),
    /** Characters sent to the provider by this job: what it is billed on. */
    characters: integer().notNull().default(0),
    error: text(),
    log: jsonb().$type<ImportLogEntry[]>().notNull().default([]),
    createdByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.createdAt), index().on(t.bookId)],
);

export const aiJobs = pgTable(
  "ai_jobs",
  {
    id: uuid().primaryKey().defaultRandom(),
    bookId: uuid()
      .notNull()
      .references(() => books.id, { onDelete: "cascade" }),
    kind: text().$type<AiJobKind>().notNull(),
    params: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    status: importStatusEnum().notNull().default("queued"),
    stepsDone: smallint().notNull().default(0),
    stepsTotal: smallint().notNull().default(0),
    /** Tokens or characters sent to and received from providers: what the job is billed on. */
    inputTokens: integer().notNull().default(0),
    outputTokens: integer().notNull().default(0),
    error: text(),
    log: jsonb().$type<ImportLogEntry[]>().notNull().default([]),
    createdByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.createdAt), index().on(t.bookId)],
);

export const importJobs = pgTable(
  "import_jobs",
  {
    id: uuid().primaryKey().defaultRandom(),
    source: bookSourceEnum().notNull(),
    /** The URL or id the admin gave; for a PDF, the uploaded file's name. */
    sourceRef: text().notNull(),
    status: importStatusEnum().notNull().default("queued"),
    /** PDF imports: the uploaded file in private storage, its SHA-256, what the admin said about it, and what the conversion found. */
    fileKey: text(),
    fileHash: text(),
    details: jsonb().$type<PdfImportDetails>(),
    report: jsonb().$type<PdfImportReport>(),
    bookId: uuid().references(() => books.id, { onDelete: "set null" }),
    error: text(),
    log: jsonb().$type<ImportLogEntry[]>().notNull().default([]),
    createdByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.createdAt), index().on(t.fileHash)],
);

// ─── Social ─────────────────────────────────────────────────────────────────

export const clubRoleEnum = pgEnum("club_role", ["owner", "member"]);

/** A book club: people reading a book together, with a discussion that hides later chapters. */
export const clubs = pgTable(
  "clubs",
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: text().notNull(),
    name: text().notNull(),
    description: text(),
    bookId: uuid().references(() => books.id, { onDelete: "set null" }),
    ownerId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Public clubs are listed and anyone can join; private ones need the invite link. */
    isPublic: boolean().notNull().default(true),
    inviteCode: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("clubs_slug_key").on(t.slug), index().on(t.bookId)],
);

export const clubMembers = pgTable(
  "club_members",
  {
    clubId: uuid()
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: clubRoleEnum().notNull().default("member"),
    joinedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.clubId, t.userId] }), index().on(t.userId)],
);

export const clubPosts = pgTable(
  "club_posts",
  {
    id: uuid().primaryKey().defaultRandom(),
    clubId: uuid()
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The chapter the post talks about. Members who haven't reached it see it hidden. */
    chapter: integer(),
    text: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.clubId, t.createdAt)],
);

export const challengeKindEnum = pgEnum("challenge_kind", ["minutes", "books"]);

/** A group reading challenge: read N minutes or finish N books between two dates. */
export const challenges = pgTable(
  "challenges",
  {
    id: uuid().primaryKey().defaultRandom(),
    title: text().notNull(),
    kind: challengeKindEnum().notNull(),
    target: integer().notNull(),
    startsOn: date().notNull(),
    endsOn: date().notNull(),
    /** Set for a club's challenge; null for one a reader started with friends. */
    clubId: uuid().references(() => clubs.id, { onDelete: "cascade" }),
    createdByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    inviteCode: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.clubId), check("challenges_dates", sql`${t.endsOn} >= ${t.startsOn}`), check("challenges_target", sql`${t.target} > 0`)],
);

export const challengeMembers = pgTable(
  "challenge_members",
  {
    challengeId: uuid()
      .notNull()
      .references(() => challenges.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.challengeId, t.userId] }), index().on(t.userId)],
);

// ─── Billing ────────────────────────────────────────────────────────────────

export const billingProviderEnum = pgEnum("billing_provider", ["stripe", "razorpay", "app_store", "play_store"]);

/** A Premium subscription as the payment provider reports it. users.plan follows the active one. */
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: billingProviderEnum().notNull(),
    providerSubscriptionId: text().notNull(),
    providerCustomerId: text(),
    /** The provider's own status word (active, trialing, past_due, canceled, halted...). */
    status: text().notNull(),
    interval: text().notNull(),
    currentPeriodEnd: timestamp({ withTimezone: true }),
    cancelAtPeriodEnd: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("subscriptions_provider_id_key").on(t.provider, t.providerSubscriptionId), index().on(t.userId)],
);

/** A payment taken by a provider, kept for the billing page's invoice list. */
export const payments = pgTable(
  "payments",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: billingProviderEnum().notNull(),
    providerPaymentId: text().notNull(),
    /** In the currency's smallest unit (paise, cents). */
    amount: integer().notNull(),
    currency: text().notNull(),
    status: text().notNull(),
    description: text(),
    invoiceUrl: text(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("payments_provider_id_key").on(t.provider, t.providerPaymentId), index().on(t.userId)],
);

/** Webhook deliveries already handled, so a retried delivery does nothing twice. */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    provider: billingProviderEnum().notNull(),
    eventId: text().notNull(),
    type: text().notNull(),
    receivedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.eventId] })],
);

// ─── Support and analytics ──────────────────────────────────────────────────

export const contactMessages = pgTable(
  "contact_messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid().references(() => users.id, { onDelete: "set null" }),
    name: text().notNull(),
    email: text().notNull(),
    topic: text().notNull(),
    message: text().notNull(),
    handledAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.createdAt)],
);

/**
 * One use of a feature (a summary opened, a question asked, a card shared), counted for the admin
 * analytics page. No content, only what was used, by whom and on which book.
 */
export const featureEvents = pgTable(
  "feature_events",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid().references(() => users.id, { onDelete: "cascade" }),
    feature: text().notNull(),
    bookId: uuid().references(() => books.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.feature, t.createdAt), index().on(t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type Book = typeof books.$inferSelect;
export type NewBook = typeof books.$inferInsert;
export type Author = typeof authors.$inferSelect;
export type Chapter = typeof chapters.$inferSelect;
export type ImportJob = typeof importJobs.$inferSelect;
export type Genre = typeof genres.$inferSelect;
export type AudioJob = typeof audioJobs.$inferSelect;
export type AiJob = typeof aiJobs.$inferSelect;
export type Summary = typeof summaries.$inferSelect;
export type BookInsight = typeof bookInsights.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Club = typeof clubs.$inferSelect;
export type Challenge = typeof challenges.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
