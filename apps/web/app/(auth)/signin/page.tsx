import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { safeNext } from "../../lib/client";
import { getMe } from "../../lib/server";
import { AuthHeading } from "../AuthHeading";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  google_failed: "Google sign in didn't go through. Try again, or use your email and password.",
  google_unavailable: "Google sign in isn't switched on yet. Use your email and password for now.",
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next: rawNext, error } = await searchParams;
  const next = safeNext(rawNext);
  if (await getMe()) redirect(next);
  return (
    <>
      <AuthHeading title="Welcome back." sub="Your place is saved." />
      <SignInForm next={next} initialError={error ? (ERRORS[error] ?? null) : null} />
    </>
  );
}
