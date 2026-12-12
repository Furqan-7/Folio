import type { Metadata } from "next";
import Link from "next/link";
import { SubmissionPill } from "../../components/submissions/StatusPill";
import { ButtonLink, SectionHeading } from "../../components/site/ui";
import type { MySubmissionRow } from "../../lib/submissions";
import { apiGet, requireMe } from "../../lib/server";

export const metadata: Metadata = { title: "Your submissions" };

export default async function SubmissionsPage() {
  await requireMe("/submissions");
  const { data } = await apiGet<{ submissions: MySubmissionRow[] }>("/me/submissions");
  const rows = data?.submissions ?? [];
  return (
    <div className="max-w-[860px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading as="h1" title="Your submissions," sub="and where they are." />
        <ButtonLink href="/submit" variant="primary">Submit a book</ButtonLink>
      </div>
      {rows.length === 0 ? (
        <div className="mt-12 rounded-[10px] border border-dashed border-[#2b2b2b] px-6 py-12 text-center">
          <p className="text-[14px] text-white">Nothing submitted yet.</p>
          <p className="mx-auto mt-1.5 max-w-[420px] text-[13px] leading-5 text-[#8a8a8a]">
            Know a public domain book we don&apos;t have, or wrote one? Add it, and your name goes on its page.
          </p>
        </div>
      ) : (
        <ul className="mt-12 border-t border-[#191919]">
          {rows.map((s) => (
            <li key={s.id} className="border-b border-[#191919]">
              <Link href={`/submissions/${s.id}`} className="group flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-medium tracking-[-0.01em] text-white group-hover:underline group-hover:decoration-[#444] group-hover:underline-offset-[3px]">
                    {s.title}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-[#8a8a8a]">
                    {s.author} · {s.fileType.toUpperCase()} · sent {new Date(s.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                  {s.status === "rejected" && s.rejectReason && <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-5 text-[#e3a9a9]">{s.rejectReason}</p>}
                  {s.status === "changes_requested" && s.reviewNote && <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-5 text-[#e6d6a6]">{s.reviewNote}</p>}
                </div>
                <div className="flex items-center gap-3">
                  {s.bookSlug && s.bookStatus === "published" && <span className="font-mono text-[10.5px] text-[#8a8a8a]">In the library</span>}
                  <SubmissionPill status={s.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
