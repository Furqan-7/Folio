"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn } from "../../components/site/ui";
import { api } from "../../lib/client";
import { when } from "../ui";

export function MessageActions({ id, email, topic, handledAt }: { id: string; email: string; topic: string; handledAt: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function mark(handled: boolean) {
    setBusy(true);
    setError(null);
    const res = await api(`/admin/messages/${id}/handled`, { body: { handled } });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.refresh();
  }

  const reply = `mailto:${email}?subject=${encodeURIComponent(`Re: ${topic}`)}`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a href={reply} className={btn.secondary}>
        Reply by email
      </a>
      {handledAt ? (
        <>
          <span className="text-[12px] text-[#666]">Answered {when(handledAt)}</span>
          <button type="button" disabled={busy} className={btn.text} onClick={() => mark(false)}>
            Move back to “To answer”
          </button>
        </>
      ) : (
        <button type="button" disabled={busy} className={btn.primary} onClick={() => mark(true)}>
          {busy ? "One moment…" : "Mark answered"}
        </button>
      )}
      {error && <span className="text-[12px] text-[#e3a9a9]">{error}</span>}
    </div>
  );
}
