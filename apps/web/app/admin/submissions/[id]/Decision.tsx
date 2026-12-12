"use client";
import { VOICES } from "@folio/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormAlert } from "../../../components/forms/Fields";
import { inputBase, inputClass } from "../../../components/forms/styles";
import { btn } from "../../../components/site/ui";
import { api } from "../../../lib/client";

type Mode = "approve" | "request_changes" | "reject";

/** Approve (and choose what to generate), ask for changes, or reject with a reason. */
export function Decision({ id, canApprove, blocked }: { id: string; canApprove: boolean; blocked: string | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(canApprove ? "approve" : "reject");
  const [summaries, setSummaries] = useState(true);
  const [voiceId, setVoiceId] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    const body =
      mode === "approve" ? { action: mode, summaries, voiceId: voiceId || null } : mode === "reject" ? { action: mode, reason: text } : { action: mode, note: text };
    const res = await api(`/admin/submissions/${id}/decision`, { body });
    setBusy(false);
    if (!res.ok) return setError(Object.values(res.fields)[0] ?? res.error);
    router.refresh();
  }

  const tabs: [Mode, string][] = [
    ["approve", "Approve"],
    ["request_changes", "Ask for changes"],
    ["reject", "Reject"],
  ];
  return (
    <div className="space-y-4">
      <div role="tablist" className="flex gap-1">
        {tabs.map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            disabled={m === "approve" && !canApprove}
            onClick={() => setMode(m)}
            className={`rounded-[7px] px-3 py-1.5 text-[12.5px] disabled:opacity-40 ${mode === m ? "bg-[#1d1d1d] text-white" : "text-[#8a8a8a] hover:text-white"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "approve" ? (
        <div className="space-y-3">
          <p className="text-[12.5px] leading-5 text-[#8a8a8a]">
            The book is imported, credited to the uploader and published at once if its rights check passes. You can still edit it afterwards.
          </p>
          <label className="flex items-start gap-2.5 text-[13px] text-[#d6d6d6]">
            <input type="checkbox" checked={summaries} onChange={(e) => setSummaries(e.target.checked)} className="mt-[3px] accent-white" />
            <span>
              Write summaries and build the Ask index
              <span className="block text-[11.5px] text-[#666]">Needs the AI keys. Summaries still wait in the review queue.</span>
            </span>
          </label>
          <div>
            <label className="mb-1.5 block text-[12.5px] text-[#d6d6d6]" htmlFor="voice">
              Narrate in
            </label>
            <select id="voice" value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className={`${inputClass} max-w-[320px]`}>
              <option value="">No narration for now</option>
              {VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11.5px] text-[#666]">Narration costs money per character; you can start it later from the book&apos;s audio panel.</p>
          </div>
        </div>
      ) : (
        <div>
          <label className="mb-1.5 block text-[12.5px] text-[#d6d6d6]" htmlFor="why">
            {mode === "reject" ? "Reason (sent to the uploader)" : "What to change (sent to the uploader)"}
          </label>
          <textarea id="why" rows={4} value={text} onChange={(e) => setText(e.target.value)} className={`w-full py-2.5 leading-[21px] ${inputBase}`} />
        </div>
      )}
      {blocked && mode === "approve" && <FormAlert>{blocked}</FormAlert>}
      {error && <FormAlert>{error}</FormAlert>}
      <button type="button" onClick={send} disabled={busy || (mode === "approve" && !canApprove)} className={mode === "approve" ? btn.primary : btn.secondary}>
        {busy ? "One moment…" : mode === "approve" ? "Approve and add to the library" : mode === "reject" ? "Reject" : "Send back for changes"}
      </button>
    </div>
  );
}

export function JobButton({ path, label, body }: { path: string; label: string; body?: unknown }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-3">
      <button
        type="button"
        disabled={busy}
        className={btn.secondary}
        onClick={async () => {
          setBusy(true);
          const res = await api(path, { body: body ?? {} });
          setBusy(false);
          if (!res.ok) return setError(res.error);
          router.refresh();
        }}
      >
        {busy ? "One moment…" : label}
      </button>
      {error && <span className="text-[12px] text-[#e3a9a9]">{error}</span>}
    </span>
  );
}
