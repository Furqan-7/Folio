"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AI_JOB_LABEL } from "@folio/shared";
import { btn } from "../../../components/site/ui";
import { api } from "../../../lib/client";
import type { BookAi, ReviewStatus } from "../../types";
import { Panel, StatusPill } from "../../ui";

/**
 * AI for one book: summaries, takeaways and the character list (reviewed before readers see them),
 * and the passage index Ask the book searches.
 */
export function AiPanel({ bookId }: { bookId: string }) {
  const [data, setData] = useState<BookAi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api<BookAi>(`/admin/books/${bookId}/ai`, { method: "GET" });
    if (res.ok) setData(res.data);
    else setError(res.error);
  }, [bookId]);
  useEffect(() => {
    void load();
  }, [load]);
  const active = data?.jobs.filter((j) => j.status === "queued" || j.status === "running") ?? [];
  useEffect(() => {
    if (!active.length) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [active.length, load]);

  async function run(kind: "summaries" | "index", redo = false) {
    setBusy(kind);
    setError(null);
    const res = await api(`/admin/books/${bookId}/ai`, { method: "POST", body: kind === "summaries" ? { kind, redo } : { kind } });
    setBusy(null);
    if (!res.ok) setError(res.error);
    await load();
  }

  const count = (status: ReviewStatus) => (data ? data.summaries.filter((s) => s.status === status).length + data.insights.filter((i) => i.status === status).length : 0);
  const waiting = count("in_review") + count("draft");
  const lastFailed = data?.jobs.find((j) => j.status === "failed");

  return (
    <Panel title="Summaries and Ask the book" aside={active.length > 0 && <span className="font-mono text-[10.5px] text-[#666]">working…</span>}>
      {error && <p className="mb-4 rounded-[7px] border border-[#4a2a2a] bg-[#1a1313] px-3 py-2 text-[12px] leading-5 text-[#e3a9a9]">{error}</p>}
      {!data ? (
        <p className="text-[12.5px] text-[#666]">Loading…</p>
      ) : (
        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[13px] text-white">Summaries, takeaways, characters</p>
                <p className="mt-0.5 font-mono text-[10.5px] text-[#666]">
                  {data.summaries.length === 0 && data.insights.length === 0 ? "None yet" : `${count("published")} published · ${waiting} to review`}
                </p>
              </div>
              {active.some((j) => j.kind === "summaries") ? (
                <StatusPill status="running" />
              ) : (
                <button type="button" disabled={!!busy} className={`${btn.secondary} h-[28px] px-2.5 text-[11px]`} onClick={() => run("summaries")}>
                  {busy === "summaries" ? "Queuing…" : data.summaries.length ? "Write again" : "Write"}
                </button>
              )}
            </div>
            {active
              .filter((j) => j.kind === "summaries")
              .map((j) => (
                <Progress key={j.id} done={j.stepsDone} total={j.stepsTotal} />
              ))}
            {waiting > 0 && (
              <Link href={`/admin/review?book=${bookId}`} className="mt-2 inline-block text-[12px] text-white underline decoration-[#444] underline-offset-[3px]">
                Review {waiting} {waiting === 1 ? "item" : "items"}
              </Link>
            )}
          </div>
          <div className="border-t border-[#1f1f1f] pt-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[13px] text-white">Ask the book index</p>
                <p className="mt-0.5 font-mono text-[10.5px] text-[#666]">{data.index.passages ? `${data.index.passages} passages · ${data.index.models.join(", ")}` : "Not built"}</p>
              </div>
              {active.some((j) => j.kind === "index") ? (
                <StatusPill status="running" />
              ) : (
                <button type="button" disabled={!!busy} className={`${btn.secondary} h-[28px] px-2.5 text-[11px]`} onClick={() => run("index")}>
                  {busy === "index" ? "Queuing…" : data.index.passages ? "Rebuild" : "Build"}
                </button>
              )}
            </div>
            {active
              .filter((j) => j.kind === "index")
              .map((j) => (
                <Progress key={j.id} done={j.stepsDone} total={j.stepsTotal} />
              ))}
          </div>
          {lastFailed && !active.length && (
            <p className="border-t border-[#1f1f1f] pt-3 text-[12px] leading-5 text-[#e3a9a9]">
              {AI_JOB_LABEL[lastFailed.kind]} failed: {lastFailed.error}{" "}
              <Link href="/admin/review#jobs" className="text-[#8a8a8a] underline">
                jobs
              </Link>
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}

function Progress({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="mt-2">
      <div className="h-[3px] overflow-hidden rounded-full bg-[#232323]">
        <div className="h-full bg-[#d6d6d6] transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 font-mono text-[10px] text-[#666]">
        {done} of {total || "…"} steps
      </p>
    </div>
  );
}
