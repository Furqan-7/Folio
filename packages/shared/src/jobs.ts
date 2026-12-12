/** Queue names and payloads shared by the API (producer) and the worker (consumer). */
export const QUEUES = {
  import: "import",
  audio: "audio",
  ai: "ai",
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
