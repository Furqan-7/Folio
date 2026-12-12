import { CHECK_KEYS, CHECK_LABEL, OPEN_LICENSES, type CheckKey, type SubmissionChecks, type SubmissionStatus } from "@folio/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SubmissionPill } from "../../../components/submissions/StatusPill";
import { apiGet } from "../../../lib/server";
import { CHECK_TONE, fileSize } from "../../../lib/submissions";
import { PageHead, Panel, when } from "../../ui";
import { Decision, JobButton } from "./Decision";

export const metadata = { title: "Submission" };

interface Detail {
  submission: {
    id: string;
    title: string;
    author: string;
    language: string;
    description: string | null;
    isbn: string | null;
    fileType: string;
    fileName: string | null;
    fileSize: number;
    rightsType: "author" | "public_domain" | "open_license";
    rightsDetails: Record<string, string | number | undefined>;
    status: SubmissionStatus;
    checkResults: SubmissionChecks | null;
    rejectReason: string | null;
    reviewNote: string | null;
    reviewedAt: string | null;
    importError: string | null;
    bookId: string | null;
    createdAt: string;
    hasCover: boolean;
  };
  uploader: { id: string; name: string; email: string; username: string | null; emailVerifiedAt: string | null; createdAt: string; history: Record<string, number> } | null;
  reviewer: string | null;
  book: { id: string; slug: string; status: string; title: string } | null;
  similar: { id: string; title: string; slug: string; status: string; author: string }[];
  autoReject: CheckKey[];
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-[#1f1f1f] py-2.5 first:border-t-0 sm:grid-cols-[150px_1fr]">
      <dt className="font-mono text-[10.5px] leading-5 text-[#666]">{k}</dt>
      <dd className="break-words text-[13px] leading-5 text-[#d6d6d6]">{children}</dd>
    </div>
  );
}

export default async function AdminSubmission({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, status } = await apiGet<Detail>(`/admin/submissions/${id}`);
  if (status === 404) notFound();
  if (!data) return <PageHead title="Submission" sub="The API didn't answer. Is it running?" />;
  const s = data.submission;
  const r = s.rightsDetails;
  const checks = s.checkResults?.checks ?? [];
  const blocking = checks.filter((c) => c.status === "fail" && data.autoReject.includes(c.key));
  const open = s.status === "submitted" || s.status === "checking" || s.status === "in_review";

  return (
    <>
      <p className="mb-4 font-mono text-[11px] text-[#666]">
        <Link href="/admin/submissions" className="hover:text-white">
          Submissions
        </Link>{" "}
        / {s.title}
      </p>
      <PageHead title={s.title} sub={<>by {s.author}</>} actions={<SubmissionPill status={s.status} />} />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Panel
            title="Automatic checks"
            aside={
              <span className="flex items-center gap-3">
                {s.checkResults?.checkedAt && <span className="font-mono text-[10.5px] text-[#666]">{when(s.checkResults.checkedAt)}</span>}
                {open && <JobButton path={`/admin/submissions/${s.id}/recheck`} label="Run again" />}
              </span>
            }
          >
            {checks.length === 0 ? (
              <p className="text-[13px] text-[#8a8a8a]">{open ? "Waiting for the worker. If nothing happens, check the worker and Redis are running, then run again." : "Not run."}</p>
            ) : (
              <ul>
                {CHECK_KEYS.map((k) => checks.find((c) => c.key === k))
                  .filter((c) => !!c)
                  .map((c) => (
                    <li key={c.key} className="grid gap-1 border-t border-[#1f1f1f] py-3 first:border-t-0 first:pt-0 sm:grid-cols-[150px_1fr_64px] sm:gap-4">
                      <span className="text-[13px] text-white">
                        {CHECK_LABEL[c.key]}
                        {data.autoReject.includes(c.key) && <span className="block font-mono text-[10px] text-[#555]">rejects on fail</span>}
                      </span>
                      <span className="text-[12.5px] leading-5 text-[#9a9a9a]">{c.detail}</span>
                      <span className={`font-mono text-[10.5px] sm:text-right ${CHECK_TONE[c.status].cls}`}>{CHECK_TONE[c.status].label}</span>
                    </li>
                  ))}
              </ul>
            )}
          </Panel>

          <Panel title="Rights declaration">
            <dl>
              <Row k="Declared">
                {s.rightsType === "author" ? "I am the author" : s.rightsType === "public_domain" ? "Public domain" : "Open license"}
              </Row>
              {s.rightsType === "public_domain" && (
                <>
                  <Row k="First published">{r.publicationYear}</Row>
                  <Row k="Author died">{r.authorDeathYear}</Row>
                  {r.translatorName && (
                    <Row k="Translator">
                      {r.translatorName}, died {r.translatorDeathYear}
                    </Row>
                  )}
                </>
              )}
              {s.rightsType === "open_license" && (
                <Row k="License">
                  {OPEN_LICENSES[r.license as keyof typeof OPEN_LICENSES]?.name ?? r.license} ·{" "}
                  <a href={String(r.licenseUrl)} target="_blank" rel="noreferrer noopener" className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
                    {String(r.licenseUrl)}
                  </a>
                </Row>
              )}
              {s.checkResults?.rights && (
                <>
                  <Row k="India">{s.checkResults.rights.india.reason}</Row>
                  <Row k="US">{s.checkResults.rights.us.reason}</Row>
                </>
              )}
              {s.checkResults?.openLibrary?.note && <Row k="Open Library">{s.checkResults.openLibrary.note}</Row>}
              {s.isbn && <Row k="ISBN">{s.isbn}</Row>}
            </dl>
          </Panel>

          <Panel title="The file">
            <dl>
              <Row k="File">
                {s.fileName ?? s.fileType.toUpperCase()} · {fileSize(s.fileSize)} ·{" "}
                <a href={`/api/admin/submissions/${s.id}/file`} className="underline decoration-[#444] underline-offset-[3px] hover:text-white">
                  download
                </a>
                {checks.find((c) => c.key === "virus")?.status !== "pass" && <span className="block text-[11.5px] text-[#e6d6a6]">Not virus scanned. Open with care.</span>}
              </Row>
              {s.checkResults?.words != null && (
                <Row k="Text">
                  {s.checkResults.words.toLocaleString("en")} words · {s.checkResults.chapters} chapters
                  {s.checkResults.pages ? ` · ${s.checkResults.pages} pages` : ""}
                </Row>
              )}
              <Row k="Language">{s.language}</Row>
              {s.description && <Row k="Description">{s.description}</Row>}
              <Row k="Cover">
                {s.hasCover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/admin/submissions/${s.id}/cover`} alt="Uploaded cover" className="mt-1 h-[150px] rounded-[4px] border border-[#2b2b2b]" />
                ) : (
                  "None uploaded"
                )}
              </Row>
            </dl>
          </Panel>

          {data.similar.length > 0 && (
            <Panel title="Already in the library with this title">
              <ul className="space-y-1.5 text-[13px]">
                {data.similar.map((b) => (
                  <li key={b.id}>
                    <Link href={`/admin/books/${b.id}`} className="text-white underline decoration-[#444] underline-offset-[3px]">
                      {b.title}
                    </Link>{" "}
                    <span className="text-[#8a8a8a]">
                      by {b.author} · {b.status}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="space-y-6">
          <Panel title="Decision">
            {s.status === "in_review" ? (
              <Decision
                id={s.id}
                canApprove={blocking.length === 0}
                blocked={blocking.length ? `Can't approve: ${blocking.map((b) => CHECK_LABEL[b.key].toLowerCase()).join(", ")} failed.` : null}
              />
            ) : s.status === "approved" ? (
              <div className="space-y-3 text-[13px] leading-5 text-[#d6d6d6]">
                <p>
                  Approved{data.reviewer ? ` by ${data.reviewer}` : ""}
                  {s.reviewedAt ? `, ${when(s.reviewedAt)}` : ""}.
                </p>
                {data.book ? (
                  <p>
                    <Link href={`/admin/books/${data.book.id}`} className="underline decoration-[#444] underline-offset-[3px]">
                      Open the book
                    </Link>{" "}
                    <span className="text-[#8a8a8a]">({data.book.status})</span>
                  </p>
                ) : (
                  <p className="text-[#8a8a8a]">Being imported.</p>
                )}
                {s.importError && <p className="text-[12.5px] text-[#e6d6a6]">{s.importError}</p>}
                {!data.book && s.importError && <JobButton path={`/admin/submissions/${s.id}/retry-import`} label="Retry the import" />}
              </div>
            ) : s.status === "rejected" ? (
              <div className="text-[13px] leading-5">
                <p className="text-[#d6d6d6]">{data.reviewer ? `Rejected by ${data.reviewer}.` : "Rejected automatically."}</p>
                <p className="mt-2 whitespace-pre-line text-[12.5px] text-[#e3a9a9]">{s.rejectReason}</p>
              </div>
            ) : s.status === "changes_requested" ? (
              <div className="text-[13px] leading-5">
                <p className="text-[#d6d6d6]">Waiting for the uploader to send changes.</p>
                <p className="mt-2 whitespace-pre-line text-[12.5px] text-[#e6d6a6]">{s.reviewNote}</p>
              </div>
            ) : (
              <p className="text-[13px] text-[#8a8a8a]">The checks haven&apos;t finished.</p>
            )}
          </Panel>

          {data.uploader && (
            <Panel title="Uploader">
              <dl>
                <Row k="Name">
                  {data.uploader.username ? (
                    <Link href={`/u/${data.uploader.username}`} className="underline decoration-[#444] underline-offset-[3px]">
                      {data.uploader.name}
                    </Link>
                  ) : (
                    data.uploader.name
                  )}
                </Row>
                <Row k="Email">
                  {data.uploader.email} {data.uploader.emailVerifiedAt ? "" : <span className="text-[#e6d6a6]">(not confirmed)</span>}
                </Row>
                <Row k="Member since">{new Date(data.uploader.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</Row>
                <Row k="Before">
                  {Object.entries(data.uploader.history)
                    .map(([k, n]) => `${n} ${k.replace("_", " ")}`)
                    .join(", ")}
                </Row>
              </dl>
            </Panel>
          )}
          <p className="font-mono text-[10.5px] leading-[16px] text-[#555]">Sent {when(s.createdAt)}</p>
        </div>
      </div>
    </>
  );
}
