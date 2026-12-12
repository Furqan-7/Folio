import type { CheckResult, SubmissionStatus } from "@folio/shared";

export interface MySubmissionRow {
  id: string;
  title: string;
  author: string;
  status: SubmissionStatus;
  fileType: "epub" | "pdf";
  rejectReason: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
  bookSlug: string | null;
  bookStatus: string | null;
}

export interface MySubmission {
  id: string;
  title: string;
  author: string;
  language: string;
  genreIds: number[];
  description: string | null;
  isbn: string | null;
  fileType: "epub" | "pdf";
  fileName: string | null;
  fileSize: number;
  rightsType: "author" | "public_domain" | "open_license";
  rightsDetails: Record<string, unknown>;
  status: SubmissionStatus;
  rejectReason: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  hasCover: boolean;
  checks: CheckResult[];
  book: { slug: string; status: string } | null;
}

/** The look of each status, in the design's monochrome pills. */
export const SUBMISSION_TONE: Record<SubmissionStatus, string> = {
  submitted: "border-dashed border-[#3a3a3a] text-[#9a9a9a]",
  checking: "border-[#7a7a7a] text-[#e8e8e8]",
  in_review: "border-dashed border-[#7a7a7a] text-[#e8e8e8]",
  changes_requested: "border-[#8a7a4a] text-[#e6d6a6]",
  approved: "border-[#e8e8e8] text-white",
  rejected: "border-[#6a3a3a] text-[#e3a9a9]",
};

export const CHECK_TONE: Record<CheckResult["status"], { label: string; cls: string }> = {
  pass: { label: "Passed", cls: "text-[#e8e8e8]" },
  warn: { label: "Look", cls: "text-[#e6d6a6]" },
  fail: { label: "Failed", cls: "text-[#e3a9a9]" },
  not_run: { label: "Not run", cls: "text-[#666]" },
};

export function fileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const LANGUAGES: [string, string][] = [
  ["en", "English"],
  ["hi", "Hindi"],
  ["bn", "Bengali"],
  ["ta", "Tamil"],
  ["te", "Telugu"],
  ["mr", "Marathi"],
  ["ur", "Urdu"],
  ["fr", "French"],
  ["de", "German"],
  ["es", "Spanish"],
  ["it", "Italian"],
  ["pt", "Portuguese"],
  ["ru", "Russian"],
  ["la", "Latin"],
  ["el", "Greek"],
];
