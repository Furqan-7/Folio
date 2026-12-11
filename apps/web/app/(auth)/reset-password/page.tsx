import type { Metadata } from "next";
import { FormAlert, TextLink } from "../../components/forms/Fields";
import { AuthHeading } from "../AuthHeading";
import { ResetForm } from "./ResetForm";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token) {
    return (
      <>
        <AuthHeading title="This link is missing a piece." />
        <FormAlert>Open the link from your email again, or ask for a new one.</FormAlert>
        <p className="mt-6 text-[13px] text-[#8a8a8a]">
          <TextLink href="/forgot-password">Send a new reset link</TextLink>
        </p>
      </>
    );
  }
  return (
    <>
      <AuthHeading title="Choose a new password." sub="Then you’re back in.">
        This signs you out on every other device, in case your old password got out.
      </AuthHeading>
      <ResetForm token={token} />
    </>
  );
}
