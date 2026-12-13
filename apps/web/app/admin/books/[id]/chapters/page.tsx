import type { PdfImportReport, RightsCheck } from "@folio/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { apiGet } from "../../../../lib/server";
import type { BookStatus } from "../../../types";
import { PageHead, StatusPill } from "../../../ui";
import { ChapterWorkbench, type PreviewChapter } from "./ChapterWorkbench";

export interface Preview {
  book: {
    id: string;
    slug: string;
    title: string;
    status: BookStatus;
    source: string;
    wordCount: number;
    chapterCount: number;
    rightsCheck: RightsCheck | null;
    hasOriginalPdf: boolean;
  };
  import: { id: string; source: string; sourceRef: string; report: PdfImportReport | null } | null;
  locked: string | null;
  chapters: PreviewChapter[];
}

export const metadata = { title: "Chapters" };

export default async function BookChapters({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { status, data } = await apiGet<Preview>(`/admin/books/${id}/preview`);
  if (status === 404 || status === 400) notFound();
  if (!data) return <p className="text-[13.5px] text-[#8a8a8a]">The API didn&apos;t answer. Is it running?</p>;
  const { book, chapters, locked } = data;
  const report = data.import?.report ?? null;
  const rc = book.rightsCheck;

  return (
    <>
      <Link href={`/admin/books/${id}`} className="mb-6 inline-block text-[12.5px] text-[#8a8a8a] hover:text-white">
        ← {book.title}
      </Link>
      <PageHead
        title={book.source === "pdf" ? "Check the conversion" : "Chapters"}
        sub={
          <span className="flex flex-wrap items-center gap-3">
            <StatusPill status={book.status} />
            {data.import?.source === "pdf" ? <span className="font-mono text-[12px]">{data.import.sourceRef}</span> : null}
            <span>
              {book.chapterCount} chapters · {book.wordCount.toLocaleString("en-IN")} words
            </span>
          </span>
        }
      />

      <div className="mb-8 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        {report && (
          <section className="rounded-[10px] border border-[#232323] bg-[#141414] p-5">
            <h2 className="mb-4 text-[13.5px] font-medium text-white">What the conversion found</h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
              <Fact label="Pages" value={report.pages} />
              <Fact label="Pages without text" value={report.emptyPages} warn={report.emptyPages > 0} />
              <Fact label="Chapters" value={report.chapters} />
              <Fact label="Short chapters" value={report.shortChapters} warn={report.shortChapters > 0} />
            </dl>
            <p className="mt-4 text-[12.5px] leading-5 text-[#9a9a9a]">
              {report.headingsFound
                ? "Chapters were cut at the headings found in the text."
                : "No chapter headings were found, so the text was cut into equal parts. Split it at the real chapter starts below."}
            </p>
            {report.warnings.length > 0 && (
              <ul className="mt-3 space-y-1.5 text-[12.5px] leading-5 text-[#c9b37a]">
                {report.warnings.map((w) => (
                  <li key={w}>· {w}</li>
                ))}
              </ul>
            )}
          </section>
        )}
        <section className="rounded-[10px] border border-[#232323] bg-[#141414] p-5">
          <h2 className="mb-3 text-[13.5px] font-medium text-white">Rights</h2>
          {rc ? (
            <>
              <p className={`text-[13px] leading-5 ${rc.publishable ? "text-white" : "text-[#e3a9a9]"}`}>{rc.publishable ? "May be published." : "Can't be published yet."}</p>
              <p className="mt-1.5 text-[12.5px] leading-5 text-[#9a9a9a]">{rc.summary}</p>
              <ul className="mt-3 space-y-1 text-[12px] leading-5 text-[#8a8a8a]">
                <li>India: {rc.india.reason}</li>
                <li>US: {rc.us.reason}</li>
              </ul>
            </>
          ) : (
            <p className="text-[12.5px] text-[#9a9a9a]">Not checked yet.</p>
          )}
          <Link href={`/admin/books/${id}`} className="mt-4 inline-block font-mono text-[11px] text-[#8a8a8a] hover:text-white">
            Fix dates, cover and description →
          </Link>
        </section>
      </div>

      {locked && <p className="mb-6 rounded-[7px] border border-[#2b2b2b] bg-[#151515] px-3 py-2.5 text-[12.5px] leading-5 text-[#bdbdbd]">{locked}</p>}

      {chapters.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#2b2b2b] px-6 py-10 text-center text-[13px] text-[#8a8a8a]">This book has no chapters.</div>
      ) : (
        <ChapterWorkbench bookId={id} chapters={chapters} locked={Boolean(locked)} hasPdf={book.hasOriginalPdf} />
      )}
    </>
  );
}

function Fact({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div>
      <dt className="font-mono text-[10.5px] text-[#666]">{label}</dt>
      <dd className={`mt-1 text-[20px] font-semibold tabular-nums tracking-[-0.03em] ${warn ? "text-[#c9b37a]" : "text-white"}`}>{value.toLocaleString("en-IN")}</dd>
    </div>
  );
}
