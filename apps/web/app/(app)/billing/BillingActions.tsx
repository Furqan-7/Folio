"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn } from "../../components/site/ui";
import { api } from "../../lib/client";

export function BillingActions({ cancelAtPeriodEnd, canResume, canManageCard, endsOn }: { cancelAtPeriodEnd: boolean; canResume: boolean; canManageCard: boolean; endsOn: string | null }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  async function run(path: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(path);
    setErr(null);
    const res = await api<{ url?: string }>(path);
    setBusy(null);
    if (!res.ok) return setErr(res.error);
    if (res.data.url) return window.location.assign(res.data.url);
    router.refresh();
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        {canManageCard && (
          <button type="button" disabled={!!busy} onClick={() => run("/billing/portal")} className={btn.secondary}>
            {busy === "/billing/portal" ? "Opening…" : "Change card"}
          </button>
        )}
        {cancelAtPeriodEnd ? (
          canResume && (
            <button type="button" disabled={!!busy} onClick={() => run("/billing/resume")} className={btn.primary}>
              {busy ? "One moment…" : "Keep Premium"}
            </button>
          )
        ) : (
          <button
            type="button"
            disabled={!!busy}
            onClick={() => run("/billing/cancel", `Cancel Premium? You keep it${endsOn ? ` until ${endsOn}` : " until the end of this period"}, and won't be charged again.`)}
            className={btn.secondary}
          >
            {busy === "/billing/cancel" ? "Cancelling…" : "Cancel Premium"}
          </button>
        )}
      </div>
      {err && <p className="font-mono text-[11px] text-[#d58a8a]">{err}</p>}
    </div>
  );
}
