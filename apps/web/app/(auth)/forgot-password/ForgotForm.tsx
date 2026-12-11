"use client";
import { fieldErrors, forgotPasswordSchema } from "@folio/shared";
import { useState, type FormEvent } from "react";
import { api } from "../../lib/client";
import { Field, FormAlert, SubmitButton, TextLink } from "../../components/forms/Fields";

export function ForgotForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = forgotPasswordSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) return setFields(fieldErrors(parsed.error));
    setBusy(true);
    setFields({});
    setError(null);
    const res = await api("/auth/forgot-password", { body: parsed.data });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setSentTo(parsed.data.email);
  }

  if (sentTo) {
    return (
      <div className="space-y-5">
        <FormAlert tone="ok">
          If an account uses <span className="text-white">{sentTo}</span>, a reset link is on its way. It works for one hour.
        </FormAlert>
        <p className="text-[13px] leading-5 text-[#8a8a8a]">
          Nothing after a few minutes? Check spam, or <button type="button" onClick={() => setSentTo(null)} className="text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white">try another email</button>.
        </p>
        <p className="text-[13px] text-[#8a8a8a]">
          Remembered it? <TextLink href="/signin">Sign in</TextLink>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {error && <FormAlert>{error}</FormAlert>}
      <Field label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" error={fields.email} required />
      <SubmitButton busy={busy}>Send reset link</SubmitButton>
      <p className="pt-3 text-[13px] text-[#8a8a8a]">
        Remembered it? <TextLink href="/signin">Sign in</TextLink>
      </p>
    </form>
  );
}
