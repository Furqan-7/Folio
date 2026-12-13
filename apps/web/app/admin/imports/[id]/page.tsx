import Link from "next/link";
import { notFound } from "next/navigation";
import { btn } from "../../../components/site/ui";
import { apiGet } from "../../../lib/server";
import type { ImportJob } from "../../types";
import { PageHead, Panel, SOURCE_LABEL, StatusPill, when } from "../../ui";
import { AutoRefresh, RetryButton } from "../ImportForm";

export const metadata = { title: "Import log" };

export default async function ImportLog({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { status, data } = await apiGet<{ import: ImportJob }>(`/admin/imports/${id}`);
  if (status === 404 || status === 400) notFound();
  if (!data) return <p className="text-[13.5px] text-[#8a8a8a]">The API didn&apos;t answer. Is it running?</p>;
  const job = data.import;
  const active = job.status === "queued" || job.status === "running";
  return (
    <>
      <Link href="/admin/imports" className="mb-6 inline-block text-[12.5px] text-[#8a8a8a] hover:text-white">
        ← All imports
      </Link>
      {active && <AutoRefresh />}
      <PageHead
        title={job.source === "gutenberg" ? `Gutenberg #${job.sourceRef}` : job.sourceRef.replace("https://standardebooks.org/ebooks/", "")}
        sub={
          <span className="flex flex-wrap items-center gap-3">
            <StatusPill status={job.status} />
            {SOURCE_LABEL[job.source]} · started {when(job.createdAt)}
          </span>
        }
        actions={
          <>
            {job.status === "failed" && <RetryButton id={job.id} />}
            {job.bookId && (
              <Link href={`/admin/books/${job.bookId}`} className="flex h-[36px] items-center rounded-[7px] border border-[#2b2b2b] bg-[#1d1d1d] px-[14px] text-[11.5px] font-semibold text-[#ededed] hover:bg-[#252525]">
                Open book
              </Link>
            )}
            {job.bookId && job.source === "pdf" && (
              <Link href={`/admin/books/${job.bookId}/chapters`} className={btn.primary}>
                Check the conversion
              </Link>
            )}
          </>
        }
      />
      {job.error && (
        <p className="mb-6 rounded-[7px] border border-[#4a2a2a] bg-[#1a1313] px-3 py-2.5 text-[12.5px] leading-5 text-[#e3a9a9]">{job.error}</p>
      )}
      <Panel title="Log">
        <ol className="space-y-1.5 font-mono text-[11.5px] leading-5">
          {job.log.map((l, i) => (
            <li key={i} className="grid grid-cols-[150px_44px_1fr] gap-3">
              <span className="text-[#555]">{when(l.at)}</span>
              <span className={l.level === "error" ? "text-[#e3a9a9]" : l.level === "warn" ? "text-[#c9b37a]" : "text-[#666]"}>{l.level}</span>
              <span className="whitespace-pre-wrap break-words text-[#d6d6d6]">{l.message}</span>
            </li>
          ))}
        </ol>
      </Panel>
    </>
  );
}
