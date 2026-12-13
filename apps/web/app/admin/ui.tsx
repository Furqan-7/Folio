import Link from "next/link";
import type { ReactNode } from "react";
import type { BookStatus, ImportStatus, ReviewStatus } from "./types";

export const SOURCE_LABEL: Record<string, string> = {
  standard_ebooks: "Standard Ebooks",
  gutenberg: "Project Gutenberg",
  wikisource: "Wikisource",
  open_license: "Open license",
  submission: "Submission",
  pdf: "PDF",
};

const STATUS_LOOK: Record<BookStatus | ImportStatus | ReviewStatus, { label: string; cls: string }> = {
  in_review: { label: "In review", cls: "border-dashed border-[#7a7a7a] text-[#e8e8e8]" },
  rejected: { label: "Rejected", cls: "border-[#6a3a3a] text-[#e3a9a9]" },
  draft: { label: "Draft", cls: "border-[#333] text-[#9a9a9a]" },
  published: { label: "Published", cls: "border-[#e8e8e8] text-white" },
  unpublished: { label: "Unpublished", cls: "border-dashed border-[#3a3a3a] text-[#7a7a7a]" },
  taken_down: { label: "Taken down", cls: "border-[#6a3a3a] text-[#e3a9a9]" },
  queued: { label: "Queued", cls: "border-dashed border-[#3a3a3a] text-[#9a9a9a]" },
  running: { label: "Running", cls: "border-[#7a7a7a] text-[#e8e8e8]" },
  done: { label: "Done", cls: "border-[#e8e8e8] text-white" },
  failed: { label: "Failed", cls: "border-[#6a3a3a] text-[#e3a9a9]" },
};

export function StatusPill({ status }: { status: BookStatus | ImportStatus | ReviewStatus }) {
  const s = STATUS_LOOK[status];
  return <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-[2px] text-[10.5px] ${s.cls}`}>{s.label}</span>;
}

export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
      <div>
        <h1 className="text-[28px] font-medium leading-[34px] tracking-[-0.045em] text-white">{title}</h1>
        {sub && <div className="mt-2 text-[13.5px] leading-5 text-[#8a8a8a]">{sub}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, aside, children, className = "" }: { title?: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[10px] border border-[#232323] bg-[#141414] ${className}`}>
      {title && (
        <div className="flex items-center justify-between border-b border-[#1f1f1f] px-5 py-3.5">
          <h2 className="text-[13.5px] font-medium tracking-[-0.01em] text-white">{title}</h2>
          {aside}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value, href }: { label: string; value: number | string; href?: string }) {
  const body = (
    <>
      <p className="font-mono text-[11px] text-[#666]">{label}</p>
      <p className="mt-2 text-[28px] font-semibold tabular-nums tracking-[-0.04em] text-white">{value}</p>
    </>
  );
  return href ? (
    <Link href={href} className="block py-6 transition-colors hover:bg-[#131313] md:px-6">
      {body}
    </Link>
  ) : (
    <div className="py-6 md:px-6">{body}</div>
  );
}

export function when(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export const th = "px-3 py-2.5 text-left font-mono text-[10.5px] font-normal text-[#666]";
export const td = "px-3 py-3 text-[13px] text-[#d6d6d6]";
