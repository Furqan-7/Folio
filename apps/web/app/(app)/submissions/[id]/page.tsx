import { CHECK_KEYS, CHECK_LABEL, OPEN_LICENSES, type SubmissionStatus } from "@folio/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FormAlert } from "../../../components/forms/Fields";
import { SubmissionPill } from "../../../components/submissions/StatusPill";
import { SubmitForm } from "../../../components/submissions/SubmitForm";
import { ButtonLink } from "../../../components/site/ui";
import type { Genre } from "../../../lib/library";
import { CHECK_TONE, fileSize, type MySubmission } from "../../../lib/submissions";
import { apiGet, requireMe } from "../../../lib/server";
import { Withdraw } from "./Withdraw";

export const metadata: Metadata = { title: "Submission" };

const STEPS: { key: SubmissionStatus[]; label: string }[] = [
  { key: ["submitted"], label: "Sent" },
  { key: ["checking"], label: "Automatic checks" },
  { key: ["in_review", "changes_requested"], label: "Review" },
  { key: ["approved", "rejected"], label: "Decision" },
];

function rightsLine(s: MySubmission) {
  const r = s.rightsDetails as Record<string, string | number | undefined>;
  if (s.rightsType === "author") return "You are the author.";
  if (s.rightsType === "open_license") return `${OPEN_LICENSES[r.license as keyof typeof OPEN_LICENSES]?.name ?? r.license}, stated at ${r.licenseUrl}.`;
  return `Public domain: first published ${r.publicationYear}; author died ${r.authorDeathYear}${r.translatorName ? `; translated by ${r.translatorName}, who died ${r.translatorDeathYear}` : ""}.`;
}

export default async function SubmissionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const { id } = await params;
  const { sent } = await searchParams;
  await requireMe(`/submissions/${id}`);
  const { data, status } = await apiGet<{ submission: MySubmission }>(`/me/submissions/${id}`);
  if (status === 404 || !data) notFound();
  const s = data.submission;
  const genres = s.status === "changes_requested" ? ((await apiGet<{ genres: Genre[] }>("/genres")).data?.genres ?? []) : [];
  const at = STEPS.findIndex((st) => st.key.includes(s.status));
  const checks = CHECK_KEYS.map((k) => s.checks.find((c) => c.key === k)).filter((c) => !!c);

  return (
    <div className="max-w-[760px]">
      <p className="font-mono text-[11px] text-[#666]">
        <Link href="/submissions" className="hover:text-white">
          Your submissions
        </Link>{" "}
        / {s.title}
      </p>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[34px] font-medium leading-[40px] tracking-[-0.045em] text-white">{s.title}</h1>
          <p className="text-[34px] font-medium leading-[40px] tracking-[-0.045em] text-[#a9a9a9]">{s.author}</p>
        </div>
        <SubmissionPill status={s.status} />
      </div>

      {sent && s.status !== "approved" && s.status !== "rejected" && (
        <div className="mt-8">
          <FormAlert tone="ok">Thank you. We&apos;ve got it and the checks are running. We&apos;ll email you at each step.</FormAlert>
        </div>
      )}

      <ol className="mt-10 grid grid-cols-4 gap-2" aria-label="Progress">
        {STEPS.map((st, i) => (
          <li key={st.label} aria-current={i === at ? "step" : undefined}>
            <div className={`h-[3px] rounded-full ${i <= at ? (s.status === "rejected" && i === at ? "bg-[#a96a6a]" : "bg-[#e8e8e8]") : "bg-[#232323]"}`} />
            <p className={`mt-2 font-mono text-[10.5px] ${i <= at ? "text-[#d6d6d6]" : "text-[#555]"}`}>{st.label}</p>
          </li>
        ))}
      </ol>

      {s.status === "rejected" && s.rejectReason && (
        <section className="mt-10 rounded-[10px] border border-[#3a2626] bg-[#161212] p-5">
          <h2 className="text-[13.5px] font-medium text-white">Why it wasn&apos;t accepted</h2>
          <p className="mt-2 whitespace-pre-line text-[13px] leading-[21px] text-[#e3c4c4]">{s.rejectReason}</p>
          <p className="mt-3 text-[12px] leading-5 text-[#8a8a8a]">
            Think we got it wrong? Write to us through the{" "}
            <Link href="/contact?topic=submission" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
              contact page
            </Link>
            .
          </p>
        </section>
      )}
      {s.status === "approved" && (
        <section className="mt-10 rounded-[10px] border border-[#232323] bg-[#141414] p-5">
          {s.book?.status === "published" ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-[13.5px] font-medium text-white">It&apos;s in the library</h2>
                <p className="mt-1 text-[12.5px] text-[#8a8a8a]">Your name is on its page as “Added by”. Thank you.</p>
              </div>
              <ButtonLink href={`/books/${s.book.slug}`} variant="primary">Open the book</ButtonLink>
            </div>
          ) : (
            <>
              <h2 className="text-[13.5px] font-medium text-white">Approved</h2>
              <p className="mt-1 text-[12.5px] leading-5 text-[#8a8a8a]">We&apos;re adding it to the library now. We&apos;ll email you when it&apos;s live.</p>
            </>
          )}
        </section>
      )}

      {s.status === "changes_requested" && (
        <section className="mt-10">
          <div className="rounded-[10px] border border-[#3a3626] bg-[#15140f] p-5">
            <h2 className="text-[13.5px] font-medium text-white">What to change</h2>
            <p className="mt-2 whitespace-pre-line text-[13px] leading-[21px] text-[#e6d6a6]">{s.reviewNote}</p>
          </div>
          <div className="mt-10">
            <SubmitForm genres={genres} existing={s} />
          </div>
        </section>
      )}

      <section className="mt-12">
        <h2 className="font-mono text-[11px] text-[#666]">Automatic checks</h2>
        {checks.length === 0 ? (
          <p className="mt-3 text-[13px] text-[#8a8a8a]">{s.status === "submitted" || s.status === "checking" ? "Running now. This usually takes a minute or two." : "Not run."}</p>
        ) : (
          <ul className="mt-3 border-t border-[#191919]">
            {checks.map((c) => (
              <li key={c.key} className="grid gap-1 border-b border-[#191919] py-3.5 sm:grid-cols-[180px_1fr_70px] sm:gap-4">
                <span className="text-[13px] text-white">{CHECK_LABEL[c.key]}</span>
                <span className="text-[12.5px] leading-5 text-[#8a8a8a]">{c.detail}</span>
                <span className={`font-mono text-[10.5px] sm:text-right ${CHECK_TONE[c.status].cls}`}>{CHECK_TONE[c.status].label}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12">
        <h2 className="font-mono text-[11px] text-[#666]">What you sent</h2>
        <dl className="mt-3 border-t border-[#191919] text-[13px]">
          {[
            ["File", `${s.fileName ?? s.fileType.toUpperCase()} · ${fileSize(s.fileSize)}`],
            ["Rights", rightsLine(s)],
            ["ISBN", s.isbn ?? "None"],
            ["Cover", s.hasCover ? "Yes" : "None"],
            ["Sent", new Date(s.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })],
          ].map(([k, v]) => (
            <div key={k} className="grid gap-1 border-b border-[#191919] py-3 sm:grid-cols-[180px_1fr]">
              <dt className="font-mono text-[11px] leading-5 text-[#666]">{k}</dt>
              <dd className="break-words leading-5 text-[#d6d6d6]">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {s.status !== "approved" && (
        <div className="mt-10">
          <Withdraw id={s.id} />
        </div>
      )}
    </div>
  );
}
