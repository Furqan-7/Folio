import type { Metadata } from "next";
import Link from "next/link";
import { FormAlert } from "../../components/forms/Fields";
import { ButtonLink, Pill, SectionHeading } from "../../components/site/ui";
import { formatMoney, type Provider } from "../../lib/billing";
import { apiGet, requireMe } from "../../lib/server";
import { BillingActions } from "./BillingActions";
import { Refresh } from "./Refresh";

export const metadata: Metadata = { title: "Billing", robots: { index: false } };

interface BillingPage {
  plan: "free" | "premium";
  subscription: {
    provider: Provider;
    status: string;
    interval: "month" | "year";
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    canResume: boolean;
    canManageCard: boolean;
  } | null;
  payments: { id: string; provider: Provider; amount: number; currency: string; status: string; description: string | null; invoiceUrl: string | null; createdAt: string }[];
}

const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
const PROVIDER: Record<Provider, string> = { stripe: "Stripe", razorpay: "Razorpay" };

export default async function Billing({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireMe("/billing");
  const { status } = await searchParams;
  const { data } = await apiGet<BillingPage>("/me/billing");
  if (!data) throw new Error("Billing failed to load");
  const s = data.subscription;
  const waiting = status === "success" && data.plan !== "premium";

  return (
    <div className="max-w-[720px]">
      <SectionHeading as="h1" title="Billing." sub={data.plan === "premium" ? "You have Premium." : "You're on the free plan."} />

      <div className="mt-8 space-y-3">
        {status === "success" && data.plan === "premium" && <FormAlert tone="ok">Thank you. Premium is on.</FormAlert>}
        {waiting && (
          <>
            <FormAlert tone="ok">Thank you. Premium turns on as soon as the payment provider confirms the payment, usually within a minute.</FormAlert>
            <Refresh />
          </>
        )}
      </div>

      <section className="mt-10 rounded-[12px] border border-[#232323] bg-[#141414] p-5 sm:p-6">
        {s ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[15px] font-medium text-white">Premium, {s.interval === "year" ? "yearly" : "monthly"}</p>
              <Pill state={s.cancelAtPeriodEnd || s.status !== "active" ? "off" : "active"}>
                {s.cancelAtPeriodEnd ? "cancelled" : s.status === "past_due" || s.status === "pending" ? "payment due" : "active"}
              </Pill>
            </div>
            <p className="mt-2 text-[13px] leading-5 text-[#8a8a8a]">
              {s.currentPeriodEnd
                ? s.cancelAtPeriodEnd
                  ? `Premium ends on ${day(s.currentPeriodEnd)}. You won't be charged again.`
                  : `Renews on ${day(s.currentPeriodEnd)}.`
                : "Renews automatically."}{" "}
              {s.status === "past_due" || s.status === "pending" ? "The last payment failed; the provider is trying again. " : ""}
              Paid through {PROVIDER[s.provider]}.
            </p>
            <div className="mt-5">
              <BillingActions cancelAtPeriodEnd={s.cancelAtPeriodEnd} canResume={s.canResume} canManageCard={s.canManageCard} endsOn={s.currentPeriodEnd ? day(s.currentPeriodEnd) : null} />
            </div>
          </>
        ) : data.plan === "premium" ? (
          <p className="text-[13px] leading-5 text-[#8a8a8a]">Premium was given to your account by Folio. There's nothing to pay.</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-[13px] leading-5 text-[#8a8a8a]">Every book is free to read. Premium adds better voices, every summary and unlimited questions.</p>
            <ButtonLink href="/pricing" variant="primary">
              See Premium
            </ButtonLink>
          </div>
        )}
      </section>

      <section className="mt-12">
        <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">Payments</h2>
        {data.payments.length ? (
          <table className="mt-3 w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#232323] font-mono text-[10.5px] text-[#666]">
                <th className="py-2 font-normal">Date</th>
                <th className="py-2 font-normal">What</th>
                <th className="py-2 text-right font-normal">Amount</th>
                <th className="py-2 text-right font-normal">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {data.payments.map((p) => (
                <tr key={p.id} className="border-b border-[#191919]">
                  <td className="py-3 text-[#a9a9a9]">{day(p.createdAt)}</td>
                  <td className="py-3 text-[#e8e8e8]">{p.description ?? "Folio Premium"}</td>
                  <td className="py-3 text-right text-[#e8e8e8] tabular-nums">{formatMoney(p.amount, p.currency)}</td>
                  <td className="py-3 text-right">
                    {p.invoiceUrl ? (
                      <a href={p.invoiceUrl} target="_blank" rel="noreferrer" className="text-[#a9a9a9] underline decoration-[#444] underline-offset-[3px] hover:text-white">
                        Invoice
                      </a>
                    ) : (
                      <span className="font-mono text-[10.5px] text-[#666]">emailed by {PROVIDER[p.provider]}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-3 text-[13px] text-[#8a8a8a]">No payments yet.</p>
        )}
      </section>

      <p className="mt-12 text-[12px] leading-5 text-[#666]">
        Questions about a charge? Read the{" "}
        <Link href="/legal/refunds" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
          refund policy
        </Link>{" "}
        or{" "}
        <Link href="/contact?topic=billing" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
          contact us
        </Link>
        .
      </p>
    </div>
  );
}
