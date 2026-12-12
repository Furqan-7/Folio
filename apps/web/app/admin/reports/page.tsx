import Link from "next/link";
import { apiGet } from "../../lib/server";
import { PageHead, StatusPill, when } from "../ui";
import { ReportActions } from "./ReportActions";

export const metadata = { title: "Reports" };

interface Report {
  id: string;
  reason: string;
  reasonLabel: string;
  details: string | null;
  contactEmail: string | null;
  status: "open" | "actioned" | "dismissed";
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
  book: { id: string; title: string; slug: string; status: "draft" | "published" | "unpublished" | "taken_down" };
  reporter: { name: string; email: string } | null;
}

const TABS = [
  ["open", "Open"],
  ["actioned", "Taken down"],
  ["dismissed", "Dismissed"],
] as const;

export default async function AdminReports({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "open" } = await searchParams;
  const tab = TABS.some(([k]) => k === status) ? status : "open";
  const { data } = await apiGet<{ reports: Report[]; counts: Record<string, number> }>(`/admin/reports?status=${tab}`);
  const rows = data?.reports ?? [];
  return (
    <>
      <PageHead title="Reports" sub="From readers and rights holders. Copyright claims first: take a book down while you look into a credible one." />
      <nav aria-label="Filter" className="mb-6 flex flex-wrap gap-1">
        {TABS.map(([k, label]) => (
          <Link
            key={k}
            href={`/admin/reports?status=${k}`}
            aria-current={tab === k ? "page" : undefined}
            className={`rounded-[7px] px-3 py-1.5 text-[12.5px] ${tab === k ? "bg-[#1d1d1d] text-white" : "text-[#8a8a8a] hover:text-white"}`}
          >
            {label} <span className="font-mono text-[10.5px] text-[#666]">{data?.counts[k] ?? 0}</span>
          </Link>
        ))}
      </nav>
      {!data ? (
        <p className="text-[13.5px] text-[#8a8a8a]">The API didn&apos;t answer. Is it running?</p>
      ) : rows.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#2b2b2b] px-6 py-10 text-center text-[13px] text-[#8a8a8a]">No reports here.</div>
      ) : (
        <ul className="space-y-3">
          {[...rows]
            .sort((a, b) => Number(b.reason === "copyright") - Number(a.reason === "copyright"))
            .map((r) => (
              <li key={r.id} className="rounded-[10px] border border-[#232323] bg-[#141414] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[10.5px] text-[#666]">
                      {r.reasonLabel} · {when(r.createdAt)}
                    </p>
                    <p className="mt-1.5 text-[14px] text-white">
                      <Link href={`/admin/books/${r.book.id}`} className="underline decoration-[#444] underline-offset-[3px] hover:decoration-[#888]">
                        {r.book.title}
                      </Link>
                    </p>
                  </div>
                  <StatusPill status={r.book.status} />
                </div>
                {r.details && <p className="mt-3 whitespace-pre-line text-[13px] leading-5 text-[#d6d6d6]">{r.details}</p>}
                <p className="mt-3 text-[12px] text-[#8a8a8a]">
                  From {r.reporter ? `${r.reporter.name} (${r.reporter.email})` : "someone without an account"}
                  {r.contactEmail ? ` · reply to ${r.contactEmail}` : ""}
                </p>
                {r.status === "open" ? (
                  <div className="mt-4 border-t border-[#1f1f1f] pt-4">
                    <ReportActions id={r.id} />
                  </div>
                ) : (
                  <p className="mt-3 text-[12px] text-[#666]">
                    {r.status === "actioned" ? "Book taken down" : "Dismissed"}
                    {r.resolvedAt ? ` ${when(r.resolvedAt)}` : ""}
                    {r.resolution ? `: ${r.resolution}` : ""}
                  </p>
                )}
              </li>
            ))}
        </ul>
      )}
    </>
  );
}
