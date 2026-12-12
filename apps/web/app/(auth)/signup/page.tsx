import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { safeNext } from "../../lib/client";
import { getMe } from "../../lib/server";
import { AuthHeading } from "../AuthHeading";
import { SignUpForm } from "./SignUpForm";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  // New accounts go to onboarding unless they were on their way somewhere.
  const next = safeNext((await searchParams).next, "/welcome");
  if (await getMe()) redirect(next);
  return (
    <>
      <AuthHeading title="Start reading free." sub="Day one starts now." />
      <SignUpForm next={next} />
    </>
  );
}
