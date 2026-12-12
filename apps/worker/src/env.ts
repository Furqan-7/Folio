import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /** Error monitoring. Empty: failures are only logged. */
  SENTRY_DSN: z.string().optional().transform((v) => v || undefined),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  PUBLIC_FILES_URL: z.string().default("http://localhost:3000/api/files"),
  LOCAL_STORAGE_DIR: z.string().optional().transform((v) => v || undefined),
  S3_PUBLIC_BUCKET: z.string().optional(),
  S3_PRIVATE_BUCKET: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  GUTENBERG_MIRROR_URL: z
    .url()
    .default("https://mirrors.ocf.berkeley.edu/gutenberg")
    .refine((u) => !/(^|\.)gutenberg\.org$/i.test(new URL(u).hostname), {
      message: "Use a Gutenberg mirror, not gutenberg.org (their robot policy).",
    }),
  IMPORT_USER_AGENT: z.string().default("FolioImporter/0.1"),
  // Text-to-speech. Leave a key empty to switch that provider off.
  OPENAI_API_KEY: z.string().optional().transform((v) => v || undefined),
  OPENAI_TTS_MODEL: z.string().default("tts-1"),
  ELEVENLABS_API_KEY: z.string().optional().transform((v) => v || undefined),
  ELEVENLABS_MODEL: z.string().default("eleven_multilingual_v2"),
  // Summaries, takeaways and characters (Claude), and the Ask the book index (embeddings).
  ANTHROPIC_API_KEY: z.string().optional().transform((v) => v || undefined),
  AI_MODEL: z.string().default("claude-opus-5-5"),
  VOYAGE_API_KEY: z.string().optional().transform((v) => v || undefined),
  EMBEDDINGS_PROVIDER: z.enum(["voyage", "openai", ""]).optional().transform((v) => v || undefined),
  // Reminders and alerts.
  WEB_URL: z.url().default("http://localhost:3000"),
  SMTP_URL: z.string().default(""),
  MAIL_FROM: z.string().default("Folio <hello@example.com>"),
  /** Optional: only needed if push security is turned on for the Expo project. */
  EXPO_ACCESS_TOKEN: z.string().optional().transform((v) => v || undefined),
  // Virus scan for book submissions: a ClamAV daemon (clamd) reachable over TCP. Empty = not run.
  CLAMAV_HOST: z.string().optional().transform((v) => v || undefined),
  CLAMAV_PORT: z.coerce.number().int().default(3310),
  OPEN_LIBRARY_LOOKUP: z
    .enum(["true", "false", "1", "0", ""])
    .default("true")
    .transform((v) => v !== "false" && v !== "0"),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  return parsed.data;
}
