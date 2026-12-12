/** Billing as the API returns it (apps/api/src/routes/billing.ts). */
export type Provider = "stripe" | "razorpay";
export type Interval = "month" | "year";
export interface Price {
  interval: Interval;
  /** Smallest currency unit. */
  amount: number;
  currency: string;
}
export interface PlansResponse {
  providers: Record<Provider, boolean>;
  prices: Record<Provider, Price[]>;
}

export function formatMoney(amount: number, currency: string): string {
  const major = amount / 100;
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", {
      style: "currency",
      currency,
      minimumFractionDigits: Number.isInteger(major) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    return `${major.toFixed(2)} ${currency}`;
  }
}

export const PROVIDER_LABEL: Record<Provider, { name: string; how: string }> = {
  razorpay: { name: "Pay in India", how: "UPI, cards and netbanking, through Razorpay" },
  stripe: { name: "Pay by card", how: "Cards from anywhere, through Stripe" },
};

/** The lowest monthly price on offer, for the landing page; null when nothing is on sale. */
export function fromPrice(plans: PlansResponse | null): { main: string; note: string } | null {
  if (!plans) return null;
  const all = [...plans.prices.razorpay, ...plans.prices.stripe];
  const month = all.find((p) => p.interval === "month");
  const year = all.find((p) => p.interval === "year" && (!month || p.currency === month.currency));
  if (month) return { main: `${formatMoney(month.amount, month.currency)}/mo`, note: year ? `or ${formatMoney(year.amount, year.currency)} a year` : "billed monthly" };
  if (year) return { main: `${formatMoney(year.amount, year.currency)}/yr`, note: "billed yearly" };
  return null;
}
