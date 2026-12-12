import { z } from "zod";
import { AUTHOR_GRANT, checkRights, type Creator, type RightsCheck } from "./copyright";

/**
 * Book submissions: readers and authors can add a book, but nothing goes live until automatic checks
 * pass and an admin approves it. Rules here are shared by the API (form), worker (checks) and web.
 */
export const SUBMISSION_LIMITS = {
  /** Submissions one account can make in 24 hours. */
  perDay: 3,
  maxFileBytes: 50 * 1024 * 1024,
  maxCoverBytes: 5 * 1024 * 1024,
  /** Fewer words than this is not a book (or the text could not be read). */
  minWords: 1000,
} as const;

export const SUBMISSION_FILE_TYPES = { epub: "application/epub+zip", pdf: "application/pdf" } as const;
export type SubmissionFileType = keyof typeof SUBMISSION_FILE_TYPES;

/**
 * Licenses a submitter can choose. Only ones that allow commercial use: Folio sells Premium, so a
 * non-commercial license can't cover a book that Premium readers also get.
 */
export const SUBMISSION_LICENSES = ["CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0"] as const;

const thisYear = () => new Date().getUTCFullYear();
const year = z.coerce.number().int().min(1000);

export const submissionRightsSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("author") }),
  z
    .object({
      type: z.literal("public_domain"),
      publicationYear: year,
      authorDeathYear: year,
      translatorName: z.string().trim().max(200).optional().transform((v) => v || undefined),
      translatorDeathYear: year.optional(),
    })
    .refine((r) => r.publicationYear <= thisYear(), { path: ["publicationYear"], message: "That year hasn't happened yet." })
    .refine((r) => r.authorDeathYear <= thisYear(), { path: ["authorDeathYear"], message: "That year hasn't happened yet." })
    .refine((r) => !r.translatorName || r.translatorDeathYear != null, {
      path: ["translatorDeathYear"],
      message: "A translator holds their own copyright: give the year they died.",
    }),
  z.object({
    type: z.literal("open_license"),
    license: z.enum(SUBMISSION_LICENSES),
    licenseUrl: z.url({ protocol: /^https?$/ }).max(500),
  }),
]);
export type SubmissionRights = z.infer<typeof submissionRightsSchema>;

const isbn = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, "").toUpperCase())
  .refine((v) => v === "" || /^(\d{9}[\dX]|\d{13})$/.test(v), "Use a 10 or 13 digit ISBN.")
  .transform((v) => v || undefined);

/** The form's fields (the file and cover come separately, as multipart parts). */
export const submissionDetailsSchema = z.object({
  title: z.string().trim().min(1, "Give the book's title.").max(300),
  author: z.string().trim().min(1, "Give the author's name.").max(200),
  language: z.string().trim().min(2).max(12).default("en"),
  genreIds: z.array(z.number().int().positive()).max(3, "Choose up to three genres.").default([]),
  description: z.string().trim().max(4000).optional().transform((v) => v || undefined),
  isbn: isbn.optional(),
  rights: submissionRightsSchema,
  confirm: z.literal(true, { error: "Confirm you have the right to share this book." }),
});
export type SubmissionDetails = z.infer<typeof submissionDetailsSchema>;

export const SUBMISSION_STATUSES = ["submitted", "checking", "in_review", "changes_requested", "approved", "rejected"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const SUBMISSION_STATUS_LABEL: Record<SubmissionStatus, string> = {
  submitted: "Submitted",
  checking: "Being checked",
  in_review: "Waiting for review",
  changes_requested: "Changes requested",
  approved: "Approved",
  rejected: "Rejected",
};

export const CHECK_KEYS = ["file", "virus", "duplicate", "rights", "content", "quality"] as const;
export type CheckKey = (typeof CHECK_KEYS)[number];
export const CHECK_LABEL: Record<CheckKey, string> = {
  file: "File opens",
  virus: "Virus scan",
  duplicate: "Not already in the library",
  rights: "Copyright",
  content: "Content scan",
  quality: "Quality",
};

export type SubmissionCheckStatus = "pass" | "warn" | "fail" | "not_run";
export interface CheckResult {
  key: CheckKey;
  status: SubmissionCheckStatus;
  detail: string;
}

export interface SubmissionChecks {
  checkedAt: string;
  checks: CheckResult[];
  words?: number;
  chapters?: number;
  pages?: number;
  /** What Open Library said, shown to the admin as evidence. */
  openLibrary?: { authorDeathYear?: number | null; isbnTitle?: string | null; isbnYear?: number | null; note?: string };
  rights?: RightsCheck;
}

/** Checks that reject a submission on their own, without waiting for an admin. */
export const AUTO_REJECT_CHECKS: CheckKey[] = ["file", "virus", "rights"];

/**
 * The rights check for a submission, from what the submitter declared. Public domain claims run the
 * same India and US rules as the rest of the library, translator included. An author's own book
 * passes on the declaration, but an admin must still confirm who they are.
 */
export function submissionRightsCheck(rights: SubmissionRights, author: string, at = thisYear()): { result: CheckResult; check?: RightsCheck } {
  if (rights.type === "author") {
    return {
      result: {
        key: "rights",
        status: "warn",
        detail: "Declared by the author. Confirm who they are before approving: the rules can't check a living author's rights.",
      },
    };
  }
  if (rights.type === "open_license") {
    return {
      result: {
        key: "rights",
        status: "warn",
        detail: `Declared ${rights.license} (${rights.licenseUrl}). Confirm the license covers this exact text, notes and cover included.`,
      },
    };
  }
  const creators: Creator[] = [{ name: author, role: "author", deathYear: rights.authorDeathYear }];
  if (rights.translatorName) creators.push({ name: rights.translatorName, role: "translator", deathYear: rights.translatorDeathYear });
  const check = checkRights({ creators, publicationYear: rights.publicationYear, year: at });
  return {
    check,
    result: check.publishable
      ? { key: "rights", status: "pass", detail: `${check.india.reason} ${check.us.reason}` }
      : { key: "rights", status: "fail", detail: `Not public domain in both India and the US. ${check.summary}` },
  };
}

/** The book's `license` value once a submission is approved. */
export function submissionLicense(rights: SubmissionRights): { license: string; licenseUrl: string | null } {
  if (rights.type === "open_license") return { license: rights.license, licenseUrl: rights.licenseUrl };
  if (rights.type === "author") return { license: AUTHOR_GRANT, licenseUrl: null };
  return { license: "public-domain", licenseUrl: null };
}

// ─── Admin decisions ─────────────────────────────────────────────────────────

export const submissionDecisionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
    /** Queue summaries and the Ask index once the book is in. They still wait for review. */
    summaries: z.boolean().default(false),
    /** Narrate the book in this voice once it is in. */
    voiceId: z.string().max(60).nullish(),
  }),
  z.object({ action: z.literal("reject"), reason: z.string().trim().min(10, "Give the uploader a reason (10 characters or more).").max(2000) }),
  z.object({ action: z.literal("request_changes"), note: z.string().trim().min(10, "Say what needs to change (10 characters or more).").max(2000) }),
]);
export type SubmissionDecision = z.infer<typeof submissionDecisionSchema>;

// ─── Reports ─────────────────────────────────────────────────────────────────

export const REPORT_REASONS = {
  copyright: "Copyright: I hold the rights, or it isn't public domain",
  wrong_info: "Wrong author, dates or details",
  harmful: "Harmful or illegal content",
  quality: "Broken or missing text",
  other: "Something else",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

export const reportSchema = z.object({
  book: z.string().trim().min(1).max(200),
  reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]]),
  details: z.string().trim().min(10, "Tell us a little more (10 characters or more).").max(5000),
  /** Required when not signed in, so we can reply. */
  contactEmail: z.email("Enter a valid email address.").max(320).optional().or(z.literal("").transform(() => undefined)),
});

export const reportDecisionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("take_down"), note: z.string().trim().min(3).max(2000) }),
  z.object({ action: z.literal("dismiss"), note: z.string().trim().max(2000).optional() }),
]);

/** Reads a stored rights declaration back. */
export function submissionRights(raw: unknown): SubmissionRights {
  return submissionRightsSchema.parse(raw);
}
