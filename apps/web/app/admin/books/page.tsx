import Link from "next/link";
import { btn } from "../../components/site/ui";
import { inputBase } from "../../components/forms/styles";
import { apiGet } from "../../lib/server";
import type { BookRow, BookStatus } from "../types";
import { PageHead, SOURCE_LABEL, StatusPill, td, th, when } from "../ui";

export const metadata = { title: "Books" };

const FILTERS: { value: BookStatus | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "draft", label: "Drafts" },
  { value: "published", label: "Published" },
  { value: "unpublished", label: "Unpublished" },
  { value: "taken_down", label: "Taken down" },
];

export default async function AdminBooks({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = FILTERS.some((f) => f.value === sp.status) ? (sp.status as BookStatus) : "";
  const q = (sp.q ?? "").slice(0, 100);
  const page = Math.max(1, Number(sp.page) || 1);
  const params = new URLSearchParams({ page: String(page) });
  if (status) params.set("status", status);
  if (q) params.set("q", q);
  const { data } = await apiGet<{ books: BookRow[]; total: number; page: number; pageSize: number }>(`/admin/books?${params}`);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const link = (over: Record<string, string | number>) => {
    const p = new URLSearchParams({ ...(status && { status }), ...(q && { q }), ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, String(v)])) });
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    const s = p.toString();
    return `/admin/books${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHead title="Books" sub={data ? `${data.total} ${data.total === 1 ? "book" : "books"}${status || q ? " match" : " in the database"}.` : "The API didn't answer."} />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <Link
              key={f.label}
              href={link({ status: f.value, page: "" })}
              className={`rounded-full border px-3 py-1 text-[12px] transition-colors ${
                status === f.value ? "border-[#e8e8e8] text-white" : "border-[#2b2b2b] text-[#8a8a8a] hover:text-white"
              }`}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <form action="/admin/books" className="flex gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <input name="q" defaultValue={q} placeholder="Title or author" aria-label="Search books" className={`${inputBase} h-[36px] w-[240px]`} />
          <button type="submit" className={btn.secondary}>Search</button>
        </form>
      </div>

      {data && data.books.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#2b2b2b] px-6 py-14 text-center">
          <p className="text-[14px] text-white">{q || status ? "No books match." : "No books yet."}</p>
          <p className="mt-2 text-[13px] text-[#8a8a8a]">
            {q || status ? "Try another search or filter." : "Import one from Standard Ebooks or Project Gutenberg to get started."}
          </p>
          {!q && !status && (
            <Link href="/admin/imports" className={`${btn.primary} mx-auto mt-6 w-fit`}>
              Import a book
            </Link>
          )}
        </div>
      ) : (
        data && (
          <div className="overflow-x-auto rounded-[10px] border border-[#232323]">
            <table className="w-full min-w-[820px] border-collapse">
              <thead className="border-b border-[#232323] bg-[#131313]">
                <tr>
                  <th className={th}>Book</th>
                  <th className={th}>Status</th>
                  <th className={th}>Rights</th>
                  <th className={th}>Source</th>
                  <th className={`${th} text-right`}>Chapters</th>
                  <th className={th}>Updated</th>
                </tr>
              </thead>
              <tbody>
                {data.books.map((b) => (
                  <tr key={b.id} className="border-t border-[#1c1c1c] first:border-t-0 hover:bg-[#131313]">
                    <td className={td}>
                      <Link href={`/admin/books/${b.id}`} className="flex items-center gap-3">
                        <span className="flex h-[42px] w-[30px] shrink-0 items-center justify-center overflow-hidden rounded-[3px] border border-[#2b2b2b] bg-[#1a1a1a]">
                          {b.coverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={b.coverUrl} alt="" className="size-full object-cover" />
                          ) : (
                            <span className="font-mono text-[8px] text-[#555]">no cover</span>
                          )}
                        </span>
                        <span>
                          <span className="block text-white hover:underline">{b.title}</span>
                          <span className="block text-[12px] text-[#8a8a8a]">{b.author}</span>
                        </span>
                      </Link>
                    </td>
                    <td className={td}>
                      <StatusPill status={b.status} />
                    </td>
                    <td className={td}>
                      <span className={`font-mono text-[11px] ${b.publishable ? "text-[#d6d6d6]" : "text-[#d58a8a]"}`}>
                        {b.publishable ? "clear" : "blocked"}
                      </span>
                    </td>
                    <td className={`${td} text-[12px] text-[#8a8a8a]`}>
                      {SOURCE_LABEL[b.source] ?? b.source}
                      <span className="block font-mono text-[10.5px] text-[#555]">{b.license}</span>
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{b.chapterCount}</td>
                    <td className={`${td} whitespace-nowrap text-[12px] text-[#8a8a8a]`}>{when(b.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {pages > 1 && (
        <div className="mt-6 flex items-center justify-between text-[12.5px] text-[#8a8a8a]">
          <span>
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={link({ page: page - 1 })} className={btn.secondary}>
                Previous
              </Link>
            )}
            {page < pages && (
              <Link href={link({ page: page + 1 })} className={btn.secondary}>
                Next
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}
