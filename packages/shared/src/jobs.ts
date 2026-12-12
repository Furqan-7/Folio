/** Queue names and payloads shared by the API (producer) and the worker (consumer). */
export const QUEUES = {
  import: "import",
  audio: "audio",
  ai: "ai",
  habit: "habit",
  submission: "submission",
} as const;

export interface ImportJobData {
  /** Row id in import_jobs. The worker reads the source and ref from there. */
  importJobId: string;
}

/** Turns a redis:// or rediss:// URL into BullMQ connection options. */
export function redisConnection(url: string) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username ? decodeURIComponent(u.username) : undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    db: u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0,
    tls: u.protocol === "rediss:" ? {} : undefined,
    maxRetriesPerRequest: null,
  };
}

export interface AudioJobData {
  /** Row id in audio_jobs. */
  audioJobId: string;
}

export interface AiJobData {
  /** Row id in ai_jobs. */
  aiJobId: string;
}

/**
 * Habit queue: "tick" runs every few minutes and sends the reminders that are due; "new_book" tells
 * readers who asked about a book that was just published.
 */
export type HabitJobData = { kind: "tick" } | { kind: "new_book"; bookId: string };

/** How often the reminder tick runs. Reminders go out within this many minutes of the chosen time. */
export const HABIT_TICK_MINUTES = 5;

/** Submission queue: "check" runs the automatic checks; "import" adds an approved submission to the library. */
export type SubmissionJobData =
  | { kind: "check"; submissionId: string }
  | { kind: "import"; submissionId: string; summaries: boolean; voiceId: string | null };
