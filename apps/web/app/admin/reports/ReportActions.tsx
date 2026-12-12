"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { inputClass } from "../../components/forms/styles";
import { btn } from "../../components/site/ui";
import { api } from "../../lib/client";

/** Take the book down (closes every open report on it) or dismiss this report. */
export function ReportActions({ id }: { id: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"take_down" | "dismiss" | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setError(null);
    const res = await api(`/admin/reports/${id}/decision`, { body: { action: mode, note: note || undefined } });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.refresh();
  }

  if (!mode) {
    return (
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn.secondary} onClick={() => setMode("take_down")}>
          Take the book down
        </button>
        <button type="button" className={btn.text} onClick={() => setMode("dismiss")}>
          Dismiss
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <input
        className={inputClass}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={mode === "take_down" ? "Why (kept in the book's rights notes)" : "Note for the reporter (optional)"}
        aria-label="Note"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || (mode === "take_down" && note.trim().length < 3)} className={mode === "take_down" ? btn.primary : btn.secondary} onClick={send}>
          {busy ? "One moment…" : mode === "take_down" ? "Take it down" : "Dismiss report"}
        </button>
        <button type="button" className={btn.text} onClick={() => setMode(null)}>
          Cancel
        </button>
        {error && <span className="text-[12px] text-[#e3a9a9]">{error}</span>}
      </div>
    </div>
  );
}
