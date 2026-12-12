import { z } from "zod";
import { passwordSchema } from "./validation";

/** Paths under folio's own site that a username would shadow at /u/<name>. Kept small and obvious. */
export const RESERVED_USERNAMES = new Set(["admin", "folio", "support", "help", "me", "settings", "api", "root", "staff", "official", "moderator"]);

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters.")
  .max(24, "Use at most 24 characters.")
  .regex(/^[a-z0-9_]+$/, "Use letters, numbers and underscores only.")
  .refine((u) => !RESERVED_USERNAMES.has(u), "That username is taken.");

export const ACTIVITY_VISIBILITY = ["followers", "nobody"] as const;
export type ActivityVisibility = (typeof ACTIVITY_VISIBILITY)[number];

export const profileSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80),
  username: usernameSchema.nullable(),
  bio: z
    .string()
    .trim()
    .max(280, "Keep it to 280 characters.")
    .nullable()
    .transform((b) => (b ? b : null)),
  isProfilePublic: z.boolean(),
  favouriteGenreIds: z.array(z.number().int()).max(20),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const privacySchema = z.object({
  /** Who sees what you read, finish and review in their feed and on leaderboards. */
  activity: z.enum(ACTIVITY_VISIBILITY).default("followers"),
});
export type PrivacySettings = z.infer<typeof privacySchema>;

export const changePasswordSchema = z.object({
  /** Required when the account already has a password. Google-only accounts can set one. */
  current: z.string().max(200).optional(),
  next: passwordSchema,
});

export const deleteAccountSchema = z.object({
  /** The account's email, typed out, so nobody deletes an account by accident. */
  confirm: z.string().trim().toLowerCase().max(320),
  password: z.string().max(200).optional(),
});
