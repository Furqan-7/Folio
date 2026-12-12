"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn } from "../../../components/site/ui";
import { inputBase } from "../../../components/forms/styles";
import { api } from "../../../lib/client";

/** The yearly goal: books finished this year against a target the reader sets. */
export function GoalCard({ year, target, done }: { year: number; target: number | null; done: number }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(target ?? 12));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pct = target ? Math.min(100, Math.round((done / target) * 100)) : 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await api("/me/goal", { method: "PUT", body: { year, targetBooks: Number(value) } });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setEditing(false);
    router.refresh();
  }

  return (
    <div className="rounded-[12px] border border-[#232323] bg-[#141414] p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] text-[#666]">{year} goal</p>
          {target ? (
            <p className="mt-1.5 text-[26px] font-medium leading-none tracking-[-0.02em] text-white tabular-nums">
              {done}
              <span className="text-[#5a5a5a]"> / {target}</span>
            </p>
          ) : (
            <p className="mt-1.5 text-[14px] text-[#a9a9a9]">No goal set for {year}.</p>
          )}
        </div>
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className={`${btn.secondary} h-[28px] px-2.5 text-[11px]`}>
            {target ? "Change" : "Set a goal"}
          </button>
        )}
      </div>
      {target && !editing && (
        <>
          <div className="mt-4 h-[4px] overflow-hidden rounded-full bg-[#232323]" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={target} aria-label={`${done} of ${target} books`}>
            <div className="h-full rounded-full bg-[#e8e8e8]" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-[12px] leading-5 text-[#8a8a8a]">
            {done >= target ? "Goal reached. Anything more is a bonus." : `${target - done} to go. Books count when you mark them finished.`}
          </p>
        </>
      )}
      {editing && (
        <form onSubmit={save} className="mt-4 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-[12.5px] text-[#a9a9a9]">
            Finish
            <input type="number" min={1} max={366} value={value} onChange={(e) => setValue(e.target.value)} className={`${inputBase} h-[34px] w-[72px] text-[13px]`} aria-label="Books this year" />
            books in {year}
          </label>
          <button type="submit" disabled={busy} className={`${btn.primary} h-[34px]`}>
            {busy ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => setEditing(false)} className={`${btn.secondary} h-[34px]`}>
            Cancel
          </button>
          {error && <p className="w-full text-[12px] text-[#e3a9a9]">{error}</p>}
        </form>
      )}
    </div>
  );
}
