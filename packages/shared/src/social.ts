import { z } from "zod";

// ─── Book clubs ─────────────────────────────────────────────────────────────

export const createClubSchema = z.object({
  name: z.string().trim().min(3, "Use at least 3 characters.").max(60, "Use at most 60 characters."),
  description: z
    .string()
    .trim()
    .max(500, "Keep it to 500 characters.")
    .nullish()
    .transform((d) => d || null),
  /** The book the club is reading, by its slug. */
  bookSlug: z.string().trim().max(200).nullish(),
  isPublic: z.boolean().default(true),
});
export type CreateClubInput = z.infer<typeof createClubSchema>;

export const clubPostSchema = z.object({
  text: z.string().trim().min(1, "Write something first.").max(2000, "Keep it to 2,000 characters."),
  /** The chapter the post is about. Members who haven't got there see it hidden. */
  chapter: z.number().int().min(1).max(5000).nullish(),
});

export const joinSchema = z.object({ invite: z.string().trim().max(40).optional() });

// ─── Group challenges ───────────────────────────────────────────────────────

export const CHALLENGE_KINDS = ["minutes", "books"] as const;
export type ChallengeKind = (typeof CHALLENGE_KINDS)[number];
/** Longest a challenge can run. */
export const MAX_CHALLENGE_DAYS = 366;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date.");

export const createChallengeSchema = z
  .object({
    title: z.string().trim().min(3, "Use at least 3 characters.").max(80, "Use at most 80 characters."),
    kind: z.enum(CHALLENGE_KINDS),
    target: z.number().int().min(1, "Set a target of at least 1.").max(100_000),
    startsOn: isoDate,
    endsOn: isoDate,
    /** A club's challenge: its members can join without the invite link. */
    clubSlug: z.string().trim().max(80).nullish(),
  })
  .refine((c) => c.endsOn >= c.startsOn, { path: ["endsOn"], message: "End on or after the start." })
  .refine((c) => (Date.parse(c.endsOn) - Date.parse(c.startsOn)) / 86_400_000 <= MAX_CHALLENGE_DAYS, { path: ["endsOn"], message: "A challenge can run for a year at most." });
export type CreateChallengeInput = z.infer<typeof createChallengeSchema>;

// ─── Feature use, for the admin's analytics ─────────────────────────────────

/** Things readers do that the admin analytics page counts. Recorded by the API, or by the web app for client-only actions. */
export const TRACKED_FEATURES = [
  "share_card",
  "wrapped_view",
  "wrapped_share",
  "summary_view",
  "ask",
  "explain",
  "listen",
  "download",
  "club_post",
  "challenge_join",
] as const;
export type TrackedFeature = (typeof TRACKED_FEATURES)[number];
/** The ones the browser may report itself (everything else is recorded where it happens, on the server). */
export const CLIENT_FEATURES = ["share_card", "wrapped_share", "download"] as const satisfies readonly TrackedFeature[];
export const featureEventSchema = z.object({ feature: z.enum(CLIENT_FEATURES), bookId: z.uuid().nullish() });
