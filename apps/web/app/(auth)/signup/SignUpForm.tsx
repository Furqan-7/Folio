"use client";
import { fieldErrors, signUpSchema } from "@folio/shared";
import { useState, type FormEvent } from "react";
import { api } from "../../lib/client";
import { Field, FormAlert, GoogleButton, OrRule, SubmitButton, TextLink } from "../../components/forms/Fields";

export function SignUpForm({ next }: { next: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = signUpSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) {
      setFields(fieldErrors(parsed.error));
      setError(null);
      return;
    }
    setBusy(true);
    setFields({});
    setError(null);
    const res = await api("/auth/signup", { body: parsed.data });
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      setFields(res.fields);
      return;
    }
    window.location.assign(`/verify-email?sent=1&next=${encodeURIComponent(next)}`);
  }

  return (
    <>
      <GoogleButton next={next} label="Sign up with Google" />
      <OrRule />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {error && <FormAlert>{error}</FormAlert>}
        <Field label="Name" name="name" autoComplete="name" placeholder="What should we call you?" error={fields.name} required />
        <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" error={fields.email} required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          error={fields.password}
          required
        />
        <SubmitButton busy={busy}>Make my account</SubmitButton>
        <p className="text-[12px] leading-[18px] text-[#7a7a7a]">
          By signing up you agree to the <TextLink href="/legal/terms">Terms of service</TextLink> and the{" "}
          <TextLink href="/legal/privacy">Privacy policy</TextLink>.
        </p>
      </form>
      <p className="mt-8 text-[13px] text-[#8a8a8a]">
        Already have an account? <TextLink href={next === "/account" ? "/signin" : `/signin?next=${encodeURIComponent(next)}`}>Sign in</TextLink>
      </p>
    </>
  );
}
