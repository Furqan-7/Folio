import type { Metadata } from "next";
import Link from "next/link";
import { PLAN_LIMITS, PLANS } from "@folio/shared";
import { rowsFor } from "../../components/site/pricing/shared";
import { SectionHeading } from "../../components/site/ui";
import type { PlansResponse } from "../../lib/billing";
import { apiGet, getMe } from "../../lib/server";
import { Checkout } from "./Checkout";

export const metadata: Metadata = { title: "Pricing", description: "Folio is free to read. Premium adds better voices, every summary and unlimited questions." };

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const [me, { data: plans }, { status }] = await Promise.all([getMe(), apiGet<PlansResponse>("/billing/plans"), searchParams]);
  const onSale = plans && [...plans.prices.razorpay, ...plans.prices.stripe].length > 0;
  const rows = rowsFor("free").map((r, i) => ({ label: r.label, free: r.value, premium: rowsFor("premium")[i]!.value }));

  return (
    <div className="max-w-[880px]">
      <SectionHeading as="h1" title="Free to read." sub="Premium when you want more." lead="Every book in the library is free, with no ads. Premium adds better voices, every summary length and unlimited questions to the book." />

      {status === "cancelled" && <p className="mt-8 rounded-[7px] border border-[#2b2b2b] bg-[#141414] px-3 py-2.5 text-[12.5px] text-[#d6d6d6]">Checkout was cancelled. Nothing was charged.</p>}

      <table className="mt-12 w-full border-collapse text-left">
        <caption className="sr-only">What each plan includes</caption>
        <thead>
          <tr className="border-b border-[#232323]">
            <th scope="col" className="py-3 font-mono text-[10.5px] font-normal text-[#666]">
              Plan
            </th>
            {PLANS.map((p) => (
              <th key={p} scope="col" className="py-3 text-[14px] font-medium text-white">
                {PLAN_LIMITS[p].name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b border-[#191919]">
              <th scope="row" className="py-3 pr-4 text-[13px] font-normal text-[#a9a9a9]">
                {r.label}
              </th>
              <td className="py-3 text-[13px] text-[#e8e8e8]">{r.free}</td>
              <td className="py-3 text-[13px] text-[#e8e8e8]">{r.premium}</td>
            </tr>
          ))}
          <tr className="border-b border-[#191919]">
            <th scope="row" className="py-3 pr-4 text-[13px] font-normal text-[#a9a9a9]">
              Questions to the book
            </th>
            <td className="py-3 text-[13px] text-[#e8e8e8]">{PLAN_LIMITS.free.askPerDay} a day</td>
            <td className="py-3 text-[13px] text-[#e8e8e8]">No limit</td>
          </tr>
          <tr className="border-b border-[#191919]">
            <th scope="row" className="py-3 pr-4 text-[13px] font-normal text-[#a9a9a9]">
              Books kept offline
            </th>
            <td className="py-3 text-[13px] text-[#e8e8e8]">{PLAN_LIMITS.free.downloadBooks} at a time</td>
            <td className="py-3 text-[13px] text-[#e8e8e8]">No limit</td>
          </tr>
        </tbody>
      </table>

      <section className="mt-14" aria-labelledby="buy">
        <h2 id="buy" className="text-[15.5px] font-medium tracking-[-0.01em] text-white">
          Premium
        </h2>
        <div className="mt-5">
          {onSale ? (
            <Checkout plans={plans} signedIn={!!me} premium={me?.plan === "premium"} india />
          ) : (
            <p className="max-w-[560px] text-[13px] leading-5 text-[#8a8a8a]">
              Premium isn&apos;t on sale yet. Its price will be shown here, exactly as you&apos;ll be charged, when it is. Everything in the free plan works today.
            </p>
          )}
        </div>
      </section>

      <p className="mt-14 text-[12px] leading-5 text-[#666]">
        Read the{" "}
        <Link href="/legal/refunds" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
          refund policy
        </Link>{" "}
        and{" "}
        <Link href="/legal/terms" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
          terms
        </Link>
        . The app stores bill Premium in the mobile app separately; it isn&apos;t sold there yet.
      </p>
    </div>
  );
}
