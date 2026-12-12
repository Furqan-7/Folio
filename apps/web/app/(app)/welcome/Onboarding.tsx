"use client";
import Link from "next/link";
import { useState } from "react";
import { DAILY_MINUTES_CHOICES } from "@folio/shared";
import { inputBase } from "../../components/forms/styles";
import { btn } from "../../components/site/ui";
import { api } from "../../lib/client";
import type { Genre } from "../../lib/library";

export function Onboarding({ genres }: { genres: Genre[] }) {
  const [picked, setPicked] = useState<number[]>([]);
  const [daily, setDaily] = useState<number>(15);
  const [yearly, setYearly] = useState("12");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const year = new Date().getFullYear();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await api("/me/onboarding", {
      body: { genreIds: picked, dailyGoalMinutes: daily, yearlyGoal: Number(yearly) || 1, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    });
    if (!res.ok) {
      setBusy(false);
      return setError(res.error);
    }
    window.location.assign("/library");
  }

  const step = "font-mono text-[10.5px] text-[#666]";
  return (
    <form onSubmit={submit} className="mt-12 space-y-12">
      {genres.length > 0 && (
        <fieldset>
          <legend className={step}>1 · What do you like to read?</legend>
          <p className="mt-1.5 text-[13px] text-[#8a8a8a]">Pick a few. Recommendations and new book alerts start from these.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {genres.map((g) => {
              const on = picked.includes(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked((p) => (on ? p.filter((x) => x !== g.id) : [...p, g.id]))}
                  className={`rounded-full border px-3.5 py-1.5 text-[12.5px] transition-colors ${on ? "border-[#e8e8e8] bg-[#e8e8e8] text-[#111]" : "border-[#2e2e2e] text-[#bcbcbc] hover:border-[#444] hover:text-white"}`}
                >
                  {g.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend className={step}>{genres.length ? "2" : "1"} · How long a day?</legend>
        <p className="mt-1.5 text-[13px] text-[#8a8a8a]">A daily target, reading or listening. Any amount keeps the streak going.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {DAILY_MINUTES_CHOICES.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={daily === m}
              onClick={() => setDaily(m)}
              className={`rounded-[8px] border px-4 py-2.5 text-[13px] tabular-nums transition-colors ${daily === m ? "border-[#e8e8e8] bg-[#e8e8e8] text-[#111]" : "border-[#2e2e2e] text-[#bcbcbc] hover:border-[#444] hover:text-white"}`}
            >
              {m} min
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={step}>{genres.length ? "3" : "2"} · How many books this year?</legend>
        <p className="mt-1.5 text-[13px] text-[#8a8a8a]">Books count when you mark them finished. You can change this any time.</p>
        <label className="mt-4 flex items-center gap-3 text-[13.5px] text-[#bcbcbc]">
          <input type="number" min={1} max={366} value={yearly} onChange={(e) => setYearly(e.target.value)} className={`${inputBase} h-[40px] w-[90px] text-[15px]`} aria-label={`Books in ${year}`} />
          books in {year}
        </label>
      </fieldset>

      {error && <p className="text-[12.5px] text-[#e3a9a9]">{error}</p>}
      <div className="flex items-center gap-4 border-t border-[#191919] pt-8">
        <button type="submit" disabled={busy} className={`${btn.primary} h-[40px] px-6`}>
          {busy ? "Saving…" : "Start reading"}
        </button>
        <Link href="/library" className="text-[12.5px] text-[#8a8a8a] hover:text-white">
          Skip for now
        </Link>
      </div>
    </form>
  );
}
