import Link from "next/link";
import { voiceById } from "@folio/shared";
import { apiGet } from "../../lib/server";
import type { AudioJobRow } from "../types";
import { PageHead, StatusPill, td, th, when } from "../ui";
import { AutoRefresh, RetryButton } from "../imports/ImportForm";

export const metadata = { title: "Audio" };

export default async function AdminAudio() {
  const { data } = await apiGet<{ jobs: AudioJobRow[] }>("/admin/audio-jobs");
  const rows = data?.jobs ?? [];
  const active = rows.some((r) => r.status === "queued" || r.status === "running");
  return (
    <>
      <PageHead
        title="Audio"
        sub="AI narration runs in the worker, one chapter at a time. Start it from a book's page. A retry keeps the chapters already done."
      />
      {active && <AutoRefresh />}
      {!data ? (
        <p className="text-[13.5px] text-[#8a8a8a]">The API didn&apos;t answer. Is it running?</p>
      ) : rows.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#2b2b2b] px-6 py-10 text-center text-[13px] text-[#8a8a8a]">
          No audio generated yet. Open a published book and pick a voice in its Audio panel.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[10px] border border-[#232323]">
          <table className="w-full min-w-[760px] border-collapse">
            <thead className="border-b border-[#232323] bg-[#131313]">
              <tr>
                <th className={th}>Book</th>
                <th className={th}>Voice</th>
                <th className={th}>Status</th>
                <th className={th}>Chapters</th>
                <th className={th}>Characters</th>
                <th className={th}>Started</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-[#1c1c1c] align-top first:border-t-0">
                  <td className={td}>
                    <Link href={`/admin/books/${r.bookId}`} className="text-white underline decoration-[#444] underline-offset-[3px] hover:decoration-[#888]">
                      {r.bookTitle}
                    </Link>
                    {r.error && <span className="mt-1 block max-w-[340px] break-words text-[12px] leading-5 text-[#e3a9a9]">{r.error}</span>}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{voiceById(r.voiceId)?.label ?? r.voiceId}</td>
                  <td className={td}>
                    <StatusPill status={r.status} />
                  </td>
                  <td className={`${td} tabular-nums`}>{r.chaptersTotal ? `${r.chaptersDone}/${r.chaptersTotal}` : "—"}</td>
                  <td className={`${td} tabular-nums`}>{r.characters.toLocaleString("en-IN")}</td>
                  <td className={`${td} whitespace-nowrap text-[12px] text-[#8a8a8a]`}>{when(r.createdAt)}</td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    {r.status === "failed" && <RetryButton id={r.id} path={`/admin/audio-jobs/${r.id}/retry`} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
