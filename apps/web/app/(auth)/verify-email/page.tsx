import type { Metadata } from "next";
import { safeNext } from "../../lib/client";
import { getMe } from "../../lib/server";
import { AuthHeading } from "../AuthHeading";
import { ConfirmEmail, ResendLink } from "./VerifyEmail";
import { ButtonLink } from "../../components/site/ui";

export const metadata: Metadata = { title: "Verify your email", robots: { index: false } };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string; next?: string }> }) {
  const { token, next: rawNext } = await searchParams;
  const next = safeNext(rawNext);
  const me = await getMe();

  // From the email: confirm with a click. (Mail scanners open links; a click means a person did.)
  if (token) {
    return (
      <>
        <AuthHeading title="One click and you’re done." sub="Confirm your email." />
        <ConfirmEmail token={token} signedIn={Boolean(me)} />
      </>
    );
  }

  if (me?.emailVerified) {
    return (
      <>
        <AuthHeading title="Your email is confirmed." sub="Nothing else to do.">
          {me.email} is all set.
        </AuthHeading>
        <ButtonLink href={next} variant="primary" className="w-full">
          Continue
        </ButtonLink>
      </>
    );
  }

  return (
    <>
      <AuthHeading title="Check your inbox." sub="One last step.">
        {me ? (
          <>
            We sent a link to <span className="text-white">{me.email}</span>. Open it to confirm your email. It works for 24 hours.
          </>
        ) : (
          <>We sent a link to the email you signed up with. Open it to confirm your email. It works for 24 hours.</>
        )}
      </AuthHeading>
      <div className="space-y-3">
        <ButtonLink href={me ? next : "/signin?next=/verify-email"} variant="primary" className="w-full">
          {me ? "Continue to Folio" : "Sign in"}
        </ButtonLink>
        {me && <ResendLink />}
      </div>
      <p className="mt-8 text-[12.5px] leading-5 text-[#7a7a7a]">
        No email after a few minutes? Check spam, then send it again. You can read while you wait.
      </p>
    </>
  );
}
