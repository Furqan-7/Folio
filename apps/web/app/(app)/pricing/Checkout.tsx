"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormAlert } from "../../components/forms/Fields";
import { btn } from "../../components/site/ui";
import { formatMoney, PROVIDER_LABEL, type Interval, type PlansResponse, type Provider } from "../../lib/billing";
import { api } from "../../lib/client";

/** india: offer rupees (Razorpay) first. */
export function Checkout({ plans, signedIn, premium, india = false }: { plans: PlansResponse; signedIn: boolean; premium: boolean; india?: boolean }) {
  const intervals = (["month", "year"] as const).filter((i) => [...plans.prices.razorpay, ...plans.prices.stripe].some((p) => p.interval === i));
  const [interval, setInterval] = useState<Interval>(intervals[0] ?? "month");
  const [busy, setBusy] = useState<Provider | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const order: Provider[] = india ? ["razorpay", "stripe"] : ["stripe", "razorpay"];
  const offers = order.map((p) => ({ provider: p, price: plans.prices[p].find((x) => x.interval === interval) })).filter((o) => o.price);

  async function go(provider: Provider) {
    if (!signedIn) return router.push("/signup?next=/pricing");
    setBusy(provider);
    setErr(null);
    const res = await api<{ url: string }>("/billing/checkout", { body: { provider, interval } });
    if (!res.ok) {
      setBusy(null);
      return setErr(res.error);
    }
    window.location.assign(res.data.url);
  }

  if (premium)
    return (
      <p className="text-[13px] text-[#d6d6d6]">
        You have Premium.{" "}
        <a href="/billing" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
          Manage it
        </a>
        .
      </p>
    );

  return (
    <div>
      {intervals.length > 1 && (
        <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-[8px] border border-[#2b2b2b] bg-[#141414] p-[3px]">
          {intervals.map((i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={interval === i}
              onClick={() => setInterval(i)}
              className={`h-[30px] rounded-[6px] px-4 text-[12.5px] font-medium ${interval === i ? "bg-[#e8e8e8] text-[#111]" : "text-[#a9a9a9] hover:text-white"}`}
            >
              {i === "month" ? "Monthly" : "Yearly"}
            </button>
          ))}
        </div>
      )}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {offers.map(({ provider, price }) => (
          <div key={provider} className="flex flex-col rounded-[12px] border border-[#232323] bg-[#141414] p-5">
            <p className="text-[14px] font-medium text-white">{PROVIDER_LABEL[provider].name}</p>
            <p className="mt-1 text-[12px] leading-5 text-[#8a8a8a]">{PROVIDER_LABEL[provider].how}</p>
            <p className="mt-4 text-[24px] font-medium tracking-[-0.03em] text-white tabular-nums">
              {formatMoney(price!.amount, price!.currency)}
              <span className="ml-1.5 font-mono text-[11px] font-normal text-[#666]">a {interval}</span>
            </p>
            <button type="button" disabled={busy !== null} onClick={() => go(provider)} className={`${btn.primary} mt-5`}>
              {busy === provider ? "Opening checkout…" : signedIn ? "Get Premium" : "Sign up to get Premium"}
            </button>
          </div>
        ))}
      </div>
      {err && (
        <div className="mt-4">
          <FormAlert>{err}</FormAlert>
        </div>
      )}
      <p className="mt-4 font-mono text-[10.5px] leading-[17px] text-[#666]">
        Renews each {interval} until you cancel. Cancel any time from your billing page; Premium lasts until the end of the period you paid for. Taxes, if any, are shown at checkout.
      </p>
    </div>
  );
}
