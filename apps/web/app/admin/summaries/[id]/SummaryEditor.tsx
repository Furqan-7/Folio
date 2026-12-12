"use client";
import Link from "next/link";
import { useState } from "react";
import { SUMMARY_WORDS, VOICES } from "@folio/shared";
import { btn } from "../../../components/site/ui";
import { inputBase } from "../../../components/forms/styles";
import { api } from "../../../lib/client";
import type { ReviewStatus, SummaryDetail } from "../../types";
import { PageHead, Panel, StatusPill, when } from "../../ui";

const LENGTH_LABEL = { short: "1-minute summary", long: "15-minute summary", chapter: "Chapter summary" } as const;

const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

export function SummaryEditor({ initial }: { initial: SummaryDetail }) {
  const [detail, setDetail] = useState(initial);
  const [text, setText] = useState(initial.summary.text);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [voice, setVoice] = useState(VOICES[0]!.id);
  const s = detail.summary;
  const dirty = text !== s.text;
  const target = SUMMARY_WORDS[s.length];
  const title = s.length === "chapter" ? `Chapter ${detail.chapterNumber}${detail.chapterTitle ? `: ${detail.chapterTitle}` : ""}` : LENGTH_LABEL[s.length];

  async function save(status?: ReviewStatus) {
    setBusy(status ?? "save");
    setError(null);
    setNote(null);
    const res = await api<SummaryDetail>(`/admin/summaries/${s.id}`, { method: "PUT", body: { ...(dirty ? { text } : {}), ...(status ? { status } : {}) } });
    setBusy(null);
    if (!res.ok) return setError(res.error);
    setDetail(res.data);
    setText(res.data.summary.text);
    setNote(status === "published" ? "Published. Readers see it now." : status === "rejected" ? "Rejected." : "Saved.");
  }

  async function narrate() {
    setBusy("audio");
    setError(null);
    const res = await api(`/admin/books/${s.bookId}/ai`, { method: "POST", body: { kind: "summary_audio", summaryId: s.id, voiceId: voice } });
    setBusy(null);
    if (!res.ok) return setError(res.error);
    setNote("Audio queued. It appears here when the worker is done; reload to check.");
  }

  return (
    <>
      <PageHead
        title={title}
        sub={
          <>
            <Link href={`/admin/books/${s.bookId}`} className="underline decoration-[#444] underline-offset-[3px]">
              {detail.bookTitle}
            </Link>{" "}
            · {LENGTH_LABEL[s.length]} · last changed {when(s.updatedAt)}
          </>
        }
        actions={<StatusPill status={s.status} />}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={s.length === "long" ? 28 : 12}
            aria-label="Summary text"
            className={`${inputBase} w-full resize-y py-3 text-[14px] leading-6`}
          />
          <p className="mt-2 font-mono text-[10.5px] text-[#666]">
            {words(text).toLocaleString("en-IN")} words · aim for about {target.toLocaleString("en-IN")}
          </p>
          {error && <p className="mt-3 rounded-[7px] border border-[#4a2a2a] bg-[#1a1313] px-3 py-2 text-[12px] text-[#e3a9a9]">{error}</p>}
          {note && <p className="mt-3 text-[12.5px] text-[#a9a9a9]">{note}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} className={`${btn.primary} h-[36px] px-4 text-[12.5px]`} onClick={() => save("published")}>
              {busy === "published" ? "Publishing…" : dirty ? "Save and publish" : "Publish"}
            </button>
            {dirty && (
              <button type="button" disabled={!!busy} className={`${btn.secondary} h-[36px] px-4 text-[12.5px]`} onClick={() => save()}>
                {busy === "save" ? "Saving…" : "Save draft"}
              </button>
            )}
            {s.status !== "rejected" && (
              <button type="button" disabled={!!busy} className={`${btn.secondary} h-[36px] px-4 text-[12.5px]`} onClick={() => save("rejected")}>
                Reject
              </button>
            )}
          </div>
        </div>
        <div className="space-y-4">
          <Panel title="Copy check">
            {s.copiedRuns.length === 0 ? (
              <p className="text-[12.5px] leading-5 text-[#8a8a8a]">No run of 12 or more words matches the book. Saving re-checks.</p>
            ) : (
              <>
                <p className="text-[12.5px] leading-5 text-[#e3c389]">These runs match the book word for word. Rewrite them in our own words, or keep only short quotes that are clearly marked.</p>
                <ul className="mt-3 space-y-2">
                  {s.copiedRuns.map((r) => (
                    <li key={r} className="rounded-[6px] border border-[#2b2b2b] bg-[#111] px-2.5 py-1.5 text-[12px] leading-5 text-[#d6d6d6]">
                      &ldquo;{r}&rdquo;
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>
          {s.status === "published" && s.length !== "chapter" && (
            <Panel title="Audio">
              {s.audioUrl ? (
                <audio controls src={s.audioUrl} className="w-full" />
              ) : (
                <p className="text-[12.5px] leading-5 text-[#8a8a8a]">No audio yet. Only for books cleared as public domain or licensed.</p>
              )}
              <div className="mt-3 flex gap-2">
                <select value={voice} onChange={(e) => setVoice(e.target.value)} aria-label="Voice" className={`${inputBase} h-[32px] flex-1 text-[12px]`}>
                  {VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} · {v.accent}
                    </option>
                  ))}
                </select>
                <button type="button" disabled={!!busy} className={`${btn.secondary} h-[32px] px-3 text-[11.5px]`} onClick={narrate}>
                  {busy === "audio" ? "Queuing…" : s.audioUrl ? "Redo" : "Narrate"}
                </button>
              </div>
            </Panel>
          )}
          {s.status === "published" && (
            <Link href={`/books/${detail.bookSlug}/summary`} className="block text-[12.5px] text-[#8a8a8a] underline decoration-[#444] underline-offset-[3px]">
              See it as readers do
            </Link>
          )}
        </div>
      </div>
    </>
  );
}
