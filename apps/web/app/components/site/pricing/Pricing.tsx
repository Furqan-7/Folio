"use client";
import { PLAN_LIMITS } from "@folio/shared";
import { useRef } from "react";
import { LibraryCard } from "../objects/LibraryCard";
import { ButtonLink, container, SectionHeading } from "../ui";
import { useScrollProgress } from "../useScroll";
import { PLAN_ORDER, priceFor, rowsFor } from "./shared";

export function Pricing({ premiumPrice = null }: { premiumPrice?: { main: string; note: string } | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const p = useScrollProgress(ref, { from: 0.9, to: 0.35 });

  return (
    <section id="pricing" className={`${container} scroll-mt-24`}>
      <SectionHeading
        center
        title="Free to read."
        sub="Premium when you want more."
        lead="The whole public domain library is free. Premium adds better voices, every summary and unlimited questions."
      />
      <div ref={ref} className="mx-auto mt-[80px] grid max-w-[760px] gap-16 md:grid-cols-2 md:gap-10">
        {PLAN_ORDER.map((plan, i) => {
          const l = PLAN_LIMITS[plan];
          const price = plan === "premium" && premiumPrice ? premiumPrice : priceFor(plan);
          const featured = plan === "free";
          return (
            <div key={plan} className="flex flex-col">
              <div className="mb-5 flex items-baseline justify-between">
                <h3 className="text-[17px] font-medium tracking-[-0.03em] text-white">{l.name}</h3>
                <p className="whitespace-nowrap text-right">
                  <span className={`text-[17px] font-semibold tracking-[-0.03em] ${l.priceMonthlyInr === null && !(plan === "premium" && premiumPrice) ? "text-[#a9a9a9]" : "text-white"}`}>
                    {price.main}
                  </span>
                  <span className="ml-2 font-mono text-[11px] text-[#666]">{price.note}</span>
                </p>
              </div>
              <LibraryCard no={String(i + 1).padStart(3, "0")} title={l.name} rows={rowsFor(plan)} light={featured} p={(p - i * 0.12) / 0.64} />
              <p className="mt-6 text-[13px] leading-5 text-[#a8a8a8]">{l.blurb}</p>
              <ul className="sr-only">
                {rowsFor(plan).map((r) => (
                  <li key={r.label}>
                    {r.label}: {r.value}
                  </li>
                ))}
              </ul>
              <ButtonLink href={featured ? "/signup" : "/pricing"} variant={featured ? "primary" : "secondary"} className="mt-6 self-start">
                {featured ? "Start reading free" : premiumPrice ? "See Premium" : "Start free, upgrade later"}
              </ButtonLink>
            </div>
          );
        })}
      </div>
    </section>
  );
}
