import { z } from "zod";

/**
 * AI features: summaries, key takeaways, the character and place list, "Ask the book",
 * passage explanations and the "previously" recap. Everything the AI writes for a book is a
 * draft until an admin reviews and publishes it; chat answers go straight to the reader.
 */

export const AI_JOB_KINDS = ["summaries", "index", "summary_audio"] as const;
export type AiJobKind = (typeof AI_JOB_KINDS)[number];

export const AI_JOB_LABEL: Record<AiJobKind, string> = {
  summaries: "Summaries, takeaways and characters",
  index: "Ask the book index",
  summary_audio: "Summary audio",
};

/** Target lengths. 1-minute and 15-minute are read at about 238 words a minute. */
export const SUMMARY_WORDS = { short: 220, long: 3000, chapter: 220 } as const;

/** Copying check: a run of this many words shared with the book is flagged for the reviewer. */
export const COPY_RUN_WORDS = 12;

export const INSIGHT_KINDS = ["takeaways", "companion"] as const;
export type InsightKind = (typeof INSIGHT_KINDS)[number];

export const takeawaySchema = z.object({
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(600),
});
export type Takeaway = z.infer<typeof takeawaySchema>;

/** A person or place in the book. `chapter` is where it first appears: readers only see entries up to where they are. */
export const companionEntrySchema = z.object({
  name: z.string().trim().min(1).max(120),
  kind: z.enum(["character", "place"]),
  chapter: z.number().int().min(1),
  /** Who or what it is when first met, written so it gives nothing later away. */
  description: z.string().trim().min(1).max(400),
});
export type CompanionEntry = z.infer<typeof companionEntrySchema>;

export const insightDataSchema = {
  takeaways: z.array(takeawaySchema).max(20),
  companion: z.array(companionEntrySchema).max(300),
};

export const reviewDecisionSchema = z.object({
  status: z.enum(["draft", "in_review", "published", "rejected"]),
});

export const summaryEditSchema = z.object({
  text: z.string().trim().min(1).max(40_000).optional(),
  status: z.enum(["draft", "in_review", "published", "rejected"]).optional(),
});

export const insightEditSchema = z.object({
  data: z.unknown().optional(),
  status: z.enum(["draft", "in_review", "published", "rejected"]).optional(),
});

export const aiJobRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("summaries"), redo: z.boolean().default(false) }),
  z.object({ kind: z.literal("index") }),
  z.object({ kind: z.literal("summary_audio"), summaryId: z.uuid(), voiceId: z.string().max(60) }),
]);
export type AiJobRequest = z.infer<typeof aiJobRequestSchema>;

export const askSchema = z.object({
  question: z.string().trim().min(2, "Ask a question.").max(1000, "Keep questions under 1,000 characters."),
  /** Answers only use the book up to the end of this chapter, so they never spoil what's ahead. */
  upToChapter: z.number().int().min(1),
});

export const explainSchema = z.object({
  chapter: z.number().int().min(1),
  start: z.number().int().min(0),
  end: z.number().int().min(1),
  text: z.string().trim().min(1).max(2000, "Select a shorter passage (up to about 300 words)."),
});

/** Readers coming back after this many days see a "Previously in this book" recap. */
export const RECAP_AFTER_DAYS = 3;
/** How many earlier chapters the recap covers. */
export const RECAP_CHAPTERS = 3;

/** Passages given to the model for each question. */
export const ASK_PASSAGES = 8;
/** Characters per passage in the Ask the book index. */
export const CHUNK_CHARS = 1500;
/** Embedding size stored in Postgres (pgvector). Both providers can return this size. */
export const EMBEDDING_DIMENSIONS = 1024;

export interface AskSource {
  chapter: number;
  chapterTitle: string;
  start: number;
  end: number;
  excerpt: string;
}
