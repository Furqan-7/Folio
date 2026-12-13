import Link from "next/link";
import { apiGet } from "../../lib/server";
import type { ImportRow } from "../types";
import { PageHead, SOURCE_LABEL, StatusPill, td, th, when } from "../ui";
import { AutoRefresh, ImportForm, RetryButton } from "./ImportForm";

export const metadata = { title: "Imports" };

export default async function AdminImports() {
  const { data } = await apiGet<{ imports: ImportRow[] }>("/admin/imports");
  const rows = data?.imports ?? [];
  const active = rows.some((r) => r.status === "queued" || r.status === "running");
  return (
    <>
      <PageHead
        title="Imports"
        sub="Books come in as drafts. Check the rights panel, add a cover, then publish."
      />
      <ImportForm />
      {active && <AutoRefresh />}

      <h2 className="mb-3 mt-12 font-mono text-[11px] text-[#666]">Recent imports{active && " · refreshing while jobs run"}</h2>
      {!data ? (
        <p className="text-[13.5px] text-[#8a8a8a]">The API didn&apos;t answer. Is it running?</p>
      ) : rows.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#2b2b2b] px-6 py-10 text-center text-[13px] text-[#8a8a8a]">No imports yet.</div>
      ) : (
        <div className="overflow-x-auto rounded-[10px] border border-[#232323]">
          <table className="w-full min-w-[760px] border-collapse">
            <thead className="border-b border-[#232323] bg-[#131313]">
              <tr>
                <th className={th}>Source</th>
                <th className={th}>Status</th>
                <th className={th}>Result</th>
                <th className={th}>Started</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-[#1c1c1c] align-top first:border-t-0">
                  <td className={td}>
                    <span className="block text-[12px] text-[#8a8a8a]">{SOURCE_LABEL[r.source]}</span>
                    <span className="block break-all font-mono text-[11.5px] text-[#d6d6d6]">{r.source === "gutenberg" ? `#${r.sourceRef}` : r.source === "pdf" ? r.sourceRef : r.sourceRef.replace("https://standardebooks.org/ebooks/", "")}</span>
                  </td>
                  <td className={td}>
                    <StatusPill status={r.status} />
                  </td>
                  <td className={`${td} max-w-[360px]`}>
                    {r.bookId ? (
                      <>
                        <Link href={`/admin/books/${r.bookId}`} className="text-white underline decoration-[#444] underline-offset-[3px] hover:decoration-[#888]">
                          {r.bookTitle ?? "Open book"}
                        </Link>
                        {r.source === "pdf" && (
                          <Link href={`/admin/books/${r.bookId}/chapters`} className="mt-1 block font-mono text-[11px] text-[#8a8a8a] hover:text-white">
                            Check the conversion →
                          </Link>
                        )}
                      </>
                    ) : r.error ? (
                      <span title={r.error} className="line-clamp-2 max-w-[360px] break-words text-[12.5px] leading-5 text-[#e3a9a9]">
                        {r.error}
                      </span>
                    ) : (
                      <span className="text-[#555]">—</span>
                    )}
                  </td>
                  <td className={`${td} whitespace-nowrap text-[12px] text-[#8a8a8a]`}>{when(r.createdAt)}</td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    <span className="inline-flex items-center gap-3">
                      {r.status === "failed" && <RetryButton id={r.id} />}
                      <Link href={`/admin/imports/${r.id}`} className="font-mono text-[11px] text-[#8a8a8a] hover:text-white">
                        log
                      </Link>
                    </span>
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
