"use client";
import { useState } from "react";
import { api } from "../../lib/client";
import { FormAlert, TextLink } from "../../components/forms/Fields";
import { btn } from "../../components/site/ui";

export function ConfirmEmail({ token, signedIn }: { token: string; signedIn: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setState("busy");
    setError(null);
    const res = await api("/auth/verify-email", { body: { token } });
    if (!res.ok) {
      setState("idle");
      return setError(res.error);
    }
    setState("done");
  }

  if (state === "done") {
    return (
      <div className="space-y-5">
        <FormAlert tone="ok">Your email is confirmed. Thanks.</FormAlert>
        <a href={signedIn ? "/account" : "/signin"} className={`${btn.primary} w-full`}>
          {signedIn ? "Continue to Folio" : "Sign in"}
        </a>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {error && <FormAlert>{error}</FormAlert>}
      <button type="button" onClick={confirm} disabled={state === "busy"} className={`${btn.primary} w-full`}>
        {state === "busy" ? "One moment…" : "Confirm my email"}
      </button>
      {error && signedIn && <ResendLink />}
      {error && !signedIn && (
        <p className="text-[13px] text-[#8a8a8a]">
          <TextLink href="/signin?next=/verify-email">Sign in</TextLink> to get a new link.
        </p>
      )}
    </div>
  );
}

export function ResendLink() {
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function resend() {
    setState("busy");
    setError(null);
    const res = await api<{ ok: true; alreadyVerified?: boolean }>("/auth/resend-verification");
    if (!res.ok) {
      setState("idle");
      return setError(res.error);
    }
    if (res.data.alreadyVerified) return window.location.reload();
    setState("sent");
  }

  return (
    <div className="space-y-3">
      <button type="button" onClick={resend} disabled={state !== "idle"} className={`${btn.secondary} w-full`}>
        {state === "busy" ? "Sending…" : state === "sent" ? "Sent. Check your inbox." : "Send the link again"}
      </button>
      {error && <FormAlert>{error}</FormAlert>}
    </div>
  );
}
