import Link from "next/link";
import { AI_JOB_LABEL } from "@folio/shared";
import { apiGet } from "../../lib/server";
import { AutoRefresh, RetryButton } from "../imports/ImportForm";
import type { AiJobRow, ReviewQueue } from "../types";
import { PageHead, StatusPill, td, th, when } from "../ui";

export const metadata = { title: "Review" };

const LENGTH_LABEL = { short: "1-minute summary", long: "15-minute summary", chapter: "Chapter summary" } as const;
const INSIGHT_LABEL = { takeaways: "Key takeaways", companion: "People and places" } as const;

export default async function AdminReview({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const { book } = await searchParams;
  const [queue, jobs] = await Promise.all([apiGet<ReviewQueue>("/admin/review"), apiGet<{ jobs: AiJobRow[] }>("/admin/ai-jobs")]);
  if (!queue.data || !jobs.data) return <p className="text-[13.5px] text-[#8a8a8a]">The API didn&apos;t answer. Is it running?</p>;

  const keep = <T extends { bookId: string }>(rows: T[]) => (book ? rows.filter((r) => r.bookId === book) : rows);
  const items = [
    ...keep(queue.data.insights).map((i) => ({ ...i, href: `/admin/insights/${i.id}`, label: INSIGHT_LABEL[i.kind], order: 0 })),
    ...keep(queue.data.summaries).map((s) => ({
      ...s,
      href: `/admin/summaries/${s.id}`,
      label: s.length === "chapter" ? `${LENGTH_LABEL.chapter} · chapter ${s.chapterNumber}` : LENGTH_LABEL[s.length],
      order: s.length === "short" ? 1 : s.length === "long" ? 2 : 3 + (s.chapterNumber ?? 0),
    })),
  ].sort((a, b) => a.bookTitle.localeCompare(b.bookTitle) || a.order - b.order);
  const jobRows = jobs.data.jobs;
  const active = jobRows.some((j) => j.status === "queued" || j.status === "running");

  return (
    <>
      <PageHead
        title="Review"
        sub="Everything the AI writes waits here until a person reads it. Check it says nothing the book doesn't, and that it is in our own words: runs copied from the book are flagged."
        actions={
          book && (
            <Link href="/admin/review" className="text-[12.5px] text-[#8a8a8a] underline decoration-[#444] underline-offset-[3px]">
              All books
            </Link>
          )
        }
      />
      {active && <AutoRefresh />}
      {items.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#2b2b2b] px-6 py-10 text-center text-[13px] text-[#8a8a8a]">
          Nothing to review. Write summaries from a book&apos;s page in the catalog.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[10px] border border-[#232323]">
          <table className="w-full min-w-[680px] border-collapse">
            <thead className="border-b border-[#232323] bg-[#131313]">
              <tr>
                <th className={th}>Book</th>
                <th className={th}>Item</th>
                <th className={th}>Status</th>
                <th className={th}>Copy check</th>
                <th className={th}>Written</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id} className="border-t border-[#1c1c1c] first:border-t-0">
                  <td className={`${td} text-[#8a8a8a]`}>{r.bookTitle}</td>
                  <td className={td}>
                    <Link href={r.href} className="text-white underline decoration-[#444] underline-offset-[3px] hover:decoration-[#888]">
                      {r.label}
                    </Link>
                  </td>
                  <td className={td}>
                    <StatusPill status={r.status} />
                  </td>
                  <td className={`${td} font-mono text-[11px] ${r.copied ? "text-[#e3c389]" : "text-[#666]"}`}>{r.copied ? `${r.copied} copied ${r.copied === 1 ? "run" : "runs"}` : "clear"}</td>
                  <td className={`${td} whitespace-nowrap text-[12px] text-[#8a8a8a]`}>{when(r.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 id="jobs" className="mb-3 mt-12 scroll-mt-24 text-[15px] text-white">
        AI jobs
      </h2>
      {jobRows.length === 0 ? (
        <p className="text-[13px] text-[#8a8a8a]">No AI jobs yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-[10px] border border-[#232323]">
          <table className="w-full min-w-[760px] border-collapse">
            <thead className="border-b border-[#232323] bg-[#131313]">
              <tr>
                <th className={th}>Book</th>
                <th className={th}>Job</th>
                <th className={th}>Status</th>
                <th className={th}>Steps</th>
                <th className={th}>Tokens in / out</th>
                <th className={th}>Started</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {jobRows.map((j) => (
                <tr key={j.id} className="border-t border-[#1c1c1c] align-top first:border-t-0">
                  <td className={td}>
                    <Link href={`/admin/books/${j.bookId}`} className="text-white underline decoration-[#444] underline-offset-[3px] hover:decoration-[#888]">
                      {j.bookTitle}
                    </Link>
                    {j.error && <span className="mt-1 block max-w-[340px] break-words text-[12px] leading-5 text-[#e3a9a9]">{j.error}</span>}
                  </td>
                  <td className={`${td} text-[#8a8a8a]`}>{AI_JOB_LABEL[j.kind]}</td>
                  <td className={td}>
                    <StatusPill status={j.status} />
                  </td>
                  <td className={`${td} tabular-nums`}>{j.stepsTotal ? `${j.stepsDone}/${j.stepsTotal}` : "—"}</td>
                  <td className={`${td} tabular-nums`}>
                    {j.inputTokens.toLocaleString("en-IN")} / {j.outputTokens.toLocaleString("en-IN")}
                  </td>
                  <td className={`${td} whitespace-nowrap text-[12px] text-[#8a8a8a]`}>{when(j.createdAt)}</td>
                  <td className={`${td} whitespace-nowrap text-right`}>{j.status === "failed" && <RetryButton id={j.id} path={`/admin/ai-jobs/${j.id}/retry`} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
