import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .default("false")
  .transform((v) => v === "true" || v === "1");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().default(4000),
  WEB_URL: z.url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  AUTH_SECRET: z.string().min(32, { message: "AUTH_SECRET must be at least 32 characters" }),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  GOOGLE_EXTRA_CLIENT_IDS: z.string().default(""),
  SMTP_URL: z.string().default(""),
  MAIL_FROM: z.string().default("Folio <hello@example.com>"),
  /** Contact form messages are emailed here as well as kept in the admin inbox. Empty: admin inbox only. */
  /** Error monitoring. Empty: errors are only logged. */
  SENTRY_DSN: z.string().optional().transform((v) => v || undefined),
  SUPPORT_EMAIL: z.string().optional().transform((v) => v || undefined),
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  PUBLIC_FILES_URL: z.string().default("http://localhost:3000/api/files"),
  LOCAL_STORAGE_DIR: z.string().optional().transform((v) => v || undefined),
  S3_PUBLIC_BUCKET: z.string().optional(),
  S3_PRIVATE_BUCKET: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  /** Claude for "Ask the book" and passage explanations. */
  ANTHROPIC_API_KEY: z.string().optional().transform((v) => v || undefined),
  AI_MODEL: z.string().default("claude-opus-5-5"),
  /** Embeddings for Ask the book: the same provider the worker indexed with. */
  VOYAGE_API_KEY: z.string().optional().transform((v) => v || undefined),
  OPENAI_API_KEY: z.string().optional().transform((v) => v || undefined),
  EMBEDDINGS_PROVIDER: z.enum(["voyage", "openai", ""]).optional().transform((v) => v || undefined),
  /** Premium billing. A provider is offered once its keys and at least one plan are set. */
  STRIPE_SECRET_KEY: z.string().optional().transform((v) => v || undefined),
  STRIPE_WEBHOOK_SECRET: z.string().optional().transform((v) => v || undefined),
  STRIPE_PRICE_MONTHLY: z.string().optional().transform((v) => v || undefined),
  STRIPE_PRICE_YEARLY: z.string().optional().transform((v) => v || undefined),
  RAZORPAY_KEY_ID: z.string().optional().transform((v) => v || undefined),
  RAZORPAY_KEY_SECRET: z.string().optional().transform((v) => v || undefined),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().transform((v) => v || undefined),
  RAZORPAY_PLAN_MONTHLY: z.string().optional().transform((v) => v || undefined),
  RAZORPAY_PLAN_YEARLY: z.string().optional().transform((v) => v || undefined),
  /** Behind the Next.js proxy or a load balancer, trust X-Forwarded-For for client IPs. */
  TRUST_PROXY: bool,
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment:\n${lines}`);
  }
  return parsed.data;
}
