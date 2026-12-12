/**
 * The real plan data. The landing page, pricing page and (later) billing all read from here, so a
 * number shown anywhere on the site is a number the product actually uses.
 *
 * Prices are null until they are decided. Anything that shows a price must handle null and say so
 * plainly, never invent one.
 */
export const PLANS = ["free", "premium"] as const;
export type Plan = (typeof PLANS)[number];

export type Allowance = "yes" | "no" | "limited" | "unlimited";

export interface PlanLimits {
  name: string;
  blurb: string;
  /** Monthly price in rupees. null: not decided yet. */
  priceMonthlyInr: number | null;
  /** Yearly price in rupees. null: not decided yet. */
  priceYearlyInr: number | null;
  publicDomainLibrary: Allowance;
  voices: "basic" | "premium";
  summaryLengths: readonly SummaryLength[];
  askTheBook: Allowance;
  /** Questions to "Ask the book" and passage explanations per day. null: no limit. */
  askPerDay: number | null;
  downloads: Allowance;
  /** Books kept for offline reading on one device at a time. null: no limit. */
  downloadBooks: number | null;
  streaksAndGoals: Allowance;
}

export const SUMMARY_LENGTHS = ["short", "long", "chapter"] as const;
export type SummaryLength = (typeof SUMMARY_LENGTHS)[number];

export const SUMMARY_LENGTH_LABEL: Record<SummaryLength, string> = {
  short: "1-minute",
  long: "15-minute",
  chapter: "Chapter by chapter",
};

export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: {
    name: "Free",
    blurb: "The whole public domain library, with a basic voice and short summaries.",
    priceMonthlyInr: 0,
    priceYearlyInr: 0,
    publicDomainLibrary: "yes",
    voices: "basic",
    summaryLengths: ["short"],
    askTheBook: "limited",
    askPerDay: 10,
    downloads: "limited",
    downloadBooks: 3,
    streaksAndGoals: "yes",
  },
  premium: {
    name: "Premium",
    blurb: "Premium voices, every summary length and unlimited questions to the book.",
    priceMonthlyInr: null,
    priceYearlyInr: null,
    publicDomainLibrary: "yes",
    voices: "premium",
    summaryLengths: ["short", "long", "chapter"],
    askTheBook: "unlimited",
    askPerDay: null,
    downloads: "unlimited",
    downloadBooks: null,
    streaksAndGoals: "yes",
  },
};

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}
