"use client";
import { fieldErrors, resetPasswordSchema } from "@folio/shared";
import { useState, type FormEvent } from "react";
import { api } from "../../lib/client";
import { Field, FormAlert, SubmitButton, TextLink } from "../../components/forms/Fields";

export function ResetForm({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    const parsed = resetPasswordSchema.safeParse({ token, password });
    if (!parsed.success) return setFields(fieldErrors(parsed.error));
    if (password !== form.get("confirm")) return setFields({ confirm: "The two passwords don't match." });
    setBusy(true);
    setFields({});
    setError(null);
    const res = await api("/auth/reset-password", { body: parsed.data });
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      return;
    }
    window.location.assign("/account?reset=1");
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {error && (
        <FormAlert>
          {error} <TextLink href="/forgot-password">Send a new link</TextLink>
        </FormAlert>
      )}
      <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 8 characters." error={fields.password} required />
      <Field label="Type it again" name="confirm" type="password" autoComplete="new-password" error={fields.confirm} required />
      <SubmitButton busy={busy}>Save and sign in</SubmitButton>
    </form>
  );
}
