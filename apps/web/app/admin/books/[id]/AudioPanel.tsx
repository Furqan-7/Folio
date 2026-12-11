"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { btn } from "../../../components/site/ui";
import { api } from "../../../lib/client";
import type { AudioCoverage } from "../../types";
import { Panel, StatusPill } from "../../ui";

const PROVIDER = { openai: "OpenAI", elevenlabs: "ElevenLabs" } as Record<string, string>;

function hours(sec: number) {
  if (!sec) return "";
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/**
 * AI narration for one book. Generation runs in the worker and costs money per character,
 * so it is per voice and only once the rights check passes.
 */
export function AudioPanel({ bookId, publishable }: { bookId: string; publishable: boolean }) {
  const [data, setData] = useState<AudioCoverage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api<AudioCoverage>(`/admin/books/${bookId}/audio`, { method: "GET" });
    if (res.ok) setData(res.data);
    else setError(res.error);
  }, [bookId]);

  useEffect(() => {
    void load();
  }, [load]);

  const active = data?.jobs.some((j) => j.status === "queued" || j.status === "running");
  useEffect(() => {
    if (!active) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [active, load]);

  async function act(key: string, path: string, method: string, body?: unknown) {
    setBusy(key);
    setError(null);
    const res = await api(path, { method, body });
    setBusy(null);
    if (!res.ok) setError(res.error);
    await load();
  }

  return (
    <Panel title="Audio" aside={active && <span className="font-mono text-[10.5px] text-[#666]">generating…</span>}>
      {!publishable && (
        <p className="mb-4 text-[12.5px] leading-5 text-[#8a8a8a]">
          AI narration counts as an audiobook, so it can only be generated once the rights check passes. Listeners can still use their device&apos;s voice.
        </p>
      )}
      {error && <p className="mb-4 rounded-[7px] border border-[#4a2a2a] bg-[#1a1313] px-3 py-2 text-[12px] leading-5 text-[#e3a9a9]">{error}</p>}
      {!data ? (
        <p className="text-[12.5px] text-[#666]">Loading…</p>
      ) : (
        <>
          <ul className="divide-y divide-[#1f1f1f]">
            {data.voices.map((v) => {
              const job = data.jobs.find((j) => j.voiceId === v.id);
              const running = job && (job.status === "queued" || job.status === "running");
              const complete = data.chapters > 0 && v.chapters >= data.chapters;
              return (
                <li key={v.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-[13px] text-white">
                      {v.label} <span className="text-[#666]">· {PROVIDER[v.provider] ?? v.provider}{v.tier === "premium" ? " · premium" : ""}</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-[#666]">
                      {running
                        ? `${job.chaptersDone}/${job.chaptersTotal || data.chapters} chapters`
                        : v.chapters
                          ? `${v.chapters}/${data.chapters} chapters · ${hours(v.seconds)}`
                          : "No audio"}
                      {job?.status === "failed" && " · last run failed"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {running ? (
                      <StatusPill status={job.status} />
                    ) : (
                      <>
                        {v.chapters > 0 && (
                          <button
                            type="button"
                            disabled={!!busy}
                            className="font-mono text-[11px] text-[#8a8a8a] hover:text-[#e3a9a9]"
                            onClick={() => {
                              if (confirm(`Remove ${v.label}'s narration from this book?`)) void act(`rm-${v.id}`, `/admin/books/${bookId}/audio/${v.id}`, "DELETE");
                            }}
                          >
                            remove
                          </button>
                        )}
                        {!complete && (
                          <button
                            type="button"
                            disabled={!publishable || !!busy}
                            className={`${btn.secondary} h-[28px] px-2.5 text-[11px] disabled:opacity-40`}
                            onClick={() => act(`gen-${v.id}`, `/admin/books/${bookId}/audio`, "POST", { voiceId: v.id })}
                          >
                            {busy === `gen-${v.id}` ? "Queuing…" : v.chapters ? "Finish" : "Generate"}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {data.jobs.length > 0 && (
            <p className="mt-4 border-t border-[#1f1f1f] pt-3 text-[12px] text-[#8a8a8a]">
              <Link href="/admin/audio" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
                All audio jobs
              </Link>
            </p>
          )}
        </>
      )}
    </Panel>
  );
}
