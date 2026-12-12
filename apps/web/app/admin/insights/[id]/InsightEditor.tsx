"use client";
import Link from "next/link";
import { useState } from "react";
import type { CompanionEntry, Takeaway } from "@folio/shared";
import { btn } from "../../../components/site/ui";
import { inputBase } from "../../../components/forms/styles";
import { api } from "../../../lib/client";
import type { InsightDetail, ReviewStatus } from "../../types";
import { PageHead, Panel, StatusPill, when } from "../../ui";

const TITLE = { takeaways: "Key takeaways", companion: "People and places" } as const;

/** Edits key takeaways or the character and place list, then publishes or rejects them. */
export function InsightEditor({ initial }: { initial: InsightDetail }) {
  const [detail, setDetail] = useState(initial);
  const [rows, setRows] = useState<(Takeaway | CompanionEntry)[]>(initial.insight.data as never);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const ins = detail.insight;
  const isTakeaways = ins.kind === "takeaways";

  function change(i: number, patch: Partial<Takeaway & CompanionEntry>) {
    setRows((r) => r.map((row, j) => (j === i ? ({ ...row, ...patch } as Takeaway | CompanionEntry) : row)));
    setDirty(true);
  }
  function remove(i: number) {
    setRows((r) => r.filter((_, j) => j !== i));
    setDirty(true);
  }
  function add() {
    setRows((r) => [...r, isTakeaways ? { title: "", body: "" } : { name: "", kind: "character", chapter: 1, description: "" }]);
    setDirty(true);
  }

  async function save(status?: ReviewStatus) {
    setBusy(status ?? "save");
    setError(null);
    setNote(null);
    const res = await api<InsightDetail>(`/admin/insights/${ins.id}`, { method: "PUT", body: { ...(dirty ? { data: rows } : {}), ...(status ? { status } : {}) } });
    setBusy(null);
    if (!res.ok) return setError(res.error);
    setDetail(res.data);
    setRows(res.data.insight.data as never);
    setDirty(false);
    setNote(status === "published" ? "Published. Readers see it now." : status === "rejected" ? "Rejected." : "Saved.");
  }

  const sorted = isTakeaways ? rows.map((r, i) => ({ r, i })) : rows.map((r, i) => ({ r, i })).sort((a, b) => (a.r as CompanionEntry).chapter - (b.r as CompanionEntry).chapter);

  return (
    <>
      <PageHead
        title={TITLE[ins.kind]}
        sub={
          <>
            <Link href={`/admin/books/${ins.bookId}`} className="underline decoration-[#444] underline-offset-[3px]">
              {detail.bookTitle}
            </Link>{" "}
            · {rows.length} {isTakeaways ? "takeaways" : "entries"} · last changed {when(ins.updatedAt)}
          </>
        }
        actions={<StatusPill status={ins.status} />}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-3">
          {sorted.map(({ r, i }) =>
            isTakeaways ? (
              <div key={i} className="rounded-[10px] border border-[#232323] bg-[#141414] p-3">
                <div className="flex gap-2">
                  <input
                    value={(r as Takeaway).title}
                    onChange={(e) => change(i, { title: e.target.value })}
                    aria-label="Takeaway title"
                    className={`${inputBase} h-[34px] flex-1 text-[13px]`}
                  />
                  <RemoveButton onClick={() => remove(i)} />
                </div>
                <textarea
                  value={(r as Takeaway).body}
                  onChange={(e) => change(i, { body: e.target.value })}
                  rows={3}
                  aria-label="Takeaway text"
                  className={`${inputBase} mt-2 w-full resize-y py-2 text-[13px] leading-5`}
                />
              </div>
            ) : (
              <div key={i} className="rounded-[10px] border border-[#232323] bg-[#141414] p-3">
                <div className="flex flex-wrap gap-2">
                  <input
                    value={(r as CompanionEntry).name}
                    onChange={(e) => change(i, { name: e.target.value })}
                    aria-label="Name"
                    className={`${inputBase} h-[34px] min-w-[160px] flex-1 text-[13px]`}
                  />
                  <select
                    value={(r as CompanionEntry).kind}
                    onChange={(e) => change(i, { kind: e.target.value as CompanionEntry["kind"] })}
                    aria-label="Kind"
                    className={`${inputBase} h-[34px] text-[12.5px]`}
                  >
                    <option value="character">Person</option>
                    <option value="place">Place</option>
                  </select>
                  <label className="flex items-center gap-1.5 font-mono text-[10.5px] text-[#666]">
                    first in ch.
                    <input
                      type="number"
                      min={1}
                      max={detail.chapters || undefined}
                      value={(r as CompanionEntry).chapter}
                      onChange={(e) => change(i, { chapter: Math.max(1, Number(e.target.value) || 1) })}
                      className={`${inputBase} h-[34px] w-[64px] text-[12.5px]`}
                    />
                  </label>
                  <RemoveButton onClick={() => remove(i)} />
                </div>
                <textarea
                  value={(r as CompanionEntry).description}
                  onChange={(e) => change(i, { description: e.target.value })}
                  rows={2}
                  aria-label="Description"
                  className={`${inputBase} mt-2 w-full resize-y py-2 text-[13px] leading-5`}
                />
              </div>
            ),
          )}
          <button type="button" onClick={add} className={`${btn.secondary} h-[32px] px-3 text-[12px]`}>
            Add {isTakeaways ? "a takeaway" : "an entry"}
          </button>
          {error && <p className="rounded-[7px] border border-[#4a2a2a] bg-[#1a1313] px-3 py-2 text-[12px] text-[#e3a9a9]">{error}</p>}
          {note && <p className="text-[12.5px] text-[#a9a9a9]">{note}</p>}
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" disabled={!!busy} className={`${btn.primary} h-[36px] px-4 text-[12.5px]`} onClick={() => save("published")}>
              {busy === "published" ? "Publishing…" : dirty ? "Save and publish" : "Publish"}
            </button>
            {dirty && (
              <button type="button" disabled={!!busy} className={`${btn.secondary} h-[36px] px-4 text-[12.5px]`} onClick={() => save()}>
                {busy === "save" ? "Saving…" : "Save draft"}
              </button>
            )}
            {ins.status !== "rejected" && (
              <button type="button" disabled={!!busy} className={`${btn.secondary} h-[36px] px-4 text-[12.5px]`} onClick={() => save("rejected")}>
                Reject
              </button>
            )}
          </div>
        </div>
        <div className="space-y-4">
          <Panel title="What to check">
            <ul className="list-disc space-y-1.5 pl-4 text-[12.5px] leading-5 text-[#8a8a8a]">
              {isTakeaways ? (
                <>
                  <li>Each point is true to the book and in our own words.</li>
                  <li>No quotes longer than a short phrase.</li>
                </>
              ) : (
                <>
                  <li>The chapter is where each name first appears. Readers only see entries up to where they are.</li>
                  <li>Descriptions say who or what it is when first met, and nothing that happens later.</li>
                </>
              )}
            </ul>
          </Panel>
          {isTakeaways && (
            <Panel title="Copy check">
              {ins.copiedRuns.length === 0 ? (
                <p className="text-[12.5px] leading-5 text-[#8a8a8a]">No run of 12 or more words matches the book.</p>
              ) : (
                <ul className="space-y-2">
                  {ins.copiedRuns.map((r) => (
                    <li key={r} className="rounded-[6px] border border-[#2b2b2b] bg-[#111] px-2.5 py-1.5 text-[12px] leading-5 text-[#e3c389]">
                      &ldquo;{r}&rdquo;
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Remove" className="h-[34px] rounded-[7px] px-2 text-[12px] text-[#666] hover:bg-[#1c1c1c] hover:text-[#e3a9a9]">
      Remove
    </button>
  );
}
