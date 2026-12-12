import { CHECK_LABEL, type CheckResult, type SubmissionStatus } from "@folio/shared";
import Link from "next/link";
import { SubmissionPill } from "../../components/submissions/StatusPill";
import { apiGet } from "../../lib/server";
import { CHECK_TONE } from "../../lib/submissions";
import { PageHead, td, th, when } from "../ui";

export const metadata = { title: "Submissions" };

interface Row {
  id: string;
  title: string;
  author: string;
  status: SubmissionStatus;
  rightsType: string;
  fileType: string;
  createdAt: string;
  uploader: string;
  uploaderEmail: string;
  checks: Pick<CheckResult, "key" | "status">[];
}

const TABS = [
  ["open", "Open"],
  ["in_review", "Waiting for review"],
  ["changes_requested", "Changes requested"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["all", "All"],
] as const;

const RIGHTS = { author: "Author's own", public_domain: "Public domain", open_license: "Open license" } as Record<string, string>;

export default async function AdminSubmissions({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "open" } = await searchParams;
  const tab = TABS.some(([k]) => k === status) ? status : "open";
  const { data } = await apiGet<{ submissions: Row[]; counts: Record<string, number> }>(`/admin/submissions?status=${tab}`);
  const rows = data?.submissions ?? [];
  const c = data?.counts ?? {};
  const count = (k: string) => (k === "open" ? (c.submitted ?? 0) + (c.checking ?? 0) + (c.in_review ?? 0) : k === "all" ? Object.values(c).reduce((a, b) => a + b, 0) : (c[k] ?? 0));
  return (
    <>
      <PageHead title="Submissions" sub="Books readers and authors sent in. Automatic checks run first; a failed file, virus or copyright check rejects on its own." />
      <nav aria-label="Filter" className="mb-6 flex flex-wrap gap-1">
        {TABS.map(([k, label]) => (
          <Link
            key={k}
            href={`/admin/submissions?status=${k}`}
            aria-current={tab === k ? "page" : undefined}
            className={`rounded-[7px] px-3 py-1.5 text-[12.5px] ${tab === k ? "bg-[#1d1d1d] text-white" : "text-[#8a8a8a] hover:text-white"}`}
          >
            {label} <span className="font-mono text-[10.5px] text-[#666]">{count(k)}</span>
          </Link>
        ))}
      </nav>
      {!data ? (
        <p className="text-[13.5px] text-[#8a8a8a]">The API didn&apos;t answer. Is it running?</p>
      ) : rows.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#2b2b2b] px-6 py-10 text-center text-[13px] text-[#8a8a8a]">Nothing here.</div>
      ) : (
        <div className="overflow-x-auto rounded-[10px] border border-[#232323]">
          <table className="w-full min-w-[820px] border-collapse">
            <thead className="border-b border-[#232323] bg-[#131313]">
              <tr>
                <th className={th}>Book</th>
                <th className={th}>Rights</th>
                <th className={th}>Checks</th>
                <th className={th}>Status</th>
                <th className={th}>From</th>
                <th className={th}>Sent</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-[#1c1c1c] align-top first:border-t-0">
                  <td className={td}>
                    <Link href={`/admin/submissions/${r.id}`} className="text-white underline decoration-[#444] underline-offset-[3px] hover:decoration-[#888]">
                      {r.title}
                    </Link>
                    <span className="block text-[12px] text-[#8a8a8a]">
                      {r.author} · {r.fileType.toUpperCase()}
                    </span>
                  </td>
                  <td className={`${td} text-[12.5px]`}>{RIGHTS[r.rightsType] ?? r.rightsType}</td>
                  <td className={td}>
                    {r.checks.length === 0 ? (
                      <span className="text-[#555]">—</span>
                    ) : (
                      <span className="flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[10.5px]">
                        {r.checks.map((ch) => (
                          <span key={ch.key} className={CHECK_TONE[ch.status].cls} title={`${CHECK_LABEL[ch.key]}: ${CHECK_TONE[ch.status].label}`}>
                            {ch.key}
                            {ch.status === "pass" ? "" : ch.status === "not_run" ? " –" : ch.status === "warn" ? " ?" : " ✕"}
                          </span>
                        ))}
                      </span>
                    )}
                  </td>
                  <td className={td}>
                    <SubmissionPill status={r.status} />
                  </td>
                  <td className={`${td} text-[12.5px]`}>
                    {r.uploader}
                    <span className="block text-[11.5px] text-[#666]">{r.uploaderEmail}</span>
                  </td>
                  <td className={`${td} whitespace-nowrap text-[12px] text-[#8a8a8a]`}>{when(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
