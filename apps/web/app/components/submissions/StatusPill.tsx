import { SUBMISSION_STATUS_LABEL, type SubmissionStatus } from "@folio/shared";
import { SUBMISSION_TONE } from "../../lib/submissions";

export function SubmissionPill({ status }: { status: SubmissionStatus }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-[2px] text-[10.5px] ${SUBMISSION_TONE[status]}`}>{SUBMISSION_STATUS_LABEL[status]}</span>;
}
