import { SUBMISSION_LIMITS } from "@folio/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { ResendLink } from "../../(auth)/verify-email/VerifyEmail";
import { SubmitForm } from "../../components/submissions/SubmitForm";
import { SectionHeading } from "../../components/site/ui";
import type { Genre } from "../../lib/library";
import { apiGet, requireMe } from "../../lib/server";

export const metadata: Metadata = { title: "Submit a book" };

export default async function SubmitPage() {
  const me = await requireMe("/submit");
  const [genres, mine] = await Promise.all([
    apiGet<{ genres: Genre[] }>("/genres"),
    apiGet<{ today: number; perDay: number; emailVerified: boolean }>("/me/submissions"),
  ]);
  const today = mine.data?.today ?? 0;
  const perDay = mine.data?.perDay ?? SUBMISSION_LIMITS.perDay;

  return (
    <div className="max-w-[760px]">
      <SectionHeading as="h1" title="Add a book" sub="to the library." />
      <p className="mt-5 max-w-[560px] text-[14px] leading-[22px] text-[#8a8a8a]">
        Your own book, or a public domain or openly licensed one. Nothing goes live until it passes our checks and someone on our team
        approves it. You&apos;ll hear from us at each step.
      </p>
      <p className="mt-3 font-mono text-[11px] text-[#666]">
        {today} of {perDay} today ·{" "}
        <Link href="/submissions" className="text-[#a9a9a9] underline decoration-[#444] underline-offset-[3px] hover:text-white">
          your submissions
        </Link>
      </p>

      <div className="mt-10 border-t border-[#191919] pt-10">
        {!me.emailVerified ? (
          <div className="rounded-[10px] border border-[#232323] bg-[#141414] p-5">
            <p className="text-[13.5px] text-white">Confirm your email first</p>
            <p className="mt-1 text-[12.5px] leading-5 text-[#8a8a8a]">We need a confirmed address to tell you how your submission is going. We sent a link to {me.email}.</p>
            <div className="mt-4 max-w-[260px]">
              <ResendLink />
            </div>
          </div>
        ) : today >= perDay ? (
          <div className="rounded-[10px] border border-[#232323] bg-[#141414] p-5 text-[13px] leading-5 text-[#8a8a8a]">
            You&apos;ve sent {perDay} books today, the most for one day. Come back tomorrow.
          </div>
        ) : (
          <SubmitForm genres={genres.data?.genres ?? []} />
        )}
      </div>
    </div>
  );
}
