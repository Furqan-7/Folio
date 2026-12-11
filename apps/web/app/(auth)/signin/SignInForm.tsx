"use client";
import { fieldErrors, signInSchema } from "@folio/shared";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api } from "../../lib/client";
import { Field, FormAlert, GoogleButton, OrRule, SubmitButton, TextLink } from "../../components/forms/Fields";

export function SignInForm({ next, initialError }: { next: string; initialError: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = signInSchema.safeParse(form);
    if (!parsed.success) {
      setFields(fieldErrors(parsed.error));
      setError(null);
      return;
    }
    setBusy(true);
    setFields({});
    setError(null);
    const res = await api("/auth/signin", { body: parsed.data });
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      setFields(res.fields);
      return;
    }
    window.location.assign(next);
  }

  return (
    <>
      <GoogleButton next={next} label="Continue with Google" />
      <OrRule />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {error && <FormAlert>{error}</FormAlert>}
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" error={fields.email} required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          error={fields.password}
          required
          aside={
            <Link href="/forgot-password" className="text-[12px] text-[#8a8a8a] hover:text-white">
              Forgot password?
            </Link>
          }
        />
        <SubmitButton busy={busy}>Sign in</SubmitButton>
      </form>
      <p className="mt-8 text-[13px] text-[#8a8a8a]">
        New to Folio? <TextLink href={next === "/account" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`}>Make a free account</TextLink>
      </p>
    </>
  );
}
