import { PLAN_LIMITS, SUMMARY_LENGTH_LABEL, formatInr, type Allowance, type Plan } from "@folio/shared";
import type { CardRow } from "../objects/LibraryCard";

const ALLOWANCE: Record<Allowance, string> = { yes: "Yes", no: "No", limited: "Limited", unlimited: "Unlimited" };

/** Card rows come straight from the real plan data, so the page can never promise more than the plan gives. */
export function rowsFor(plan: Plan): CardRow[] {
  const l = PLAN_LIMITS[plan];
  return [
    { label: "Public domain library", value: ALLOWANCE[l.publicDomainLibrary], dim: l.publicDomainLibrary === "no" },
    { label: "Read-aloud voice", value: l.voices === "premium" ? "Premium" : "Basic" },
    {
      label: "Summaries",
      value: l.summaryLengths.length === 3 ? "All lengths" : l.summaryLengths.map((s) => SUMMARY_LENGTH_LABEL[s]).join(", "),
    },
    { label: "Ask the book", value: ALLOWANCE[l.askTheBook] },
    { label: "Downloads", value: ALLOWANCE[l.downloads] },
    { label: "Streaks and goals", value: ALLOWANCE[l.streaksAndGoals], dim: l.streaksAndGoals === "no" },
  ];
}

export function priceFor(plan: Plan): { main: string; note: string } {
  const l = PLAN_LIMITS[plan];
  if (l.priceMonthlyInr === null) return { main: "Not on sale yet", note: "price at launch" };
  if (l.priceMonthlyInr === 0) return { main: formatInr(0), note: "forever" };
  return {
    main: `${formatInr(l.priceMonthlyInr)}/mo`,
    note: l.priceYearlyInr ? `or ${formatInr(l.priceYearlyInr)} a year` : "billed monthly",
  };
}

export const PLAN_ORDER: Plan[] = ["free", "premium"];
