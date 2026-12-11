"use client";
import { useState } from "react";
import { api } from "../lib/client";
import { btn } from "../components/site/ui";

export function SignOutButton({ everywhere = false, className = "" }: { everywhere?: boolean; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    if (everywhere && !window.confirm("Sign out on every device, this one included?")) return;
    setBusy(true);
    const res = await api(everywhere ? "/auth/signout-all" : "/auth/signout");
    if (!res.ok) {
      setBusy(false);
      return setError(res.error);
    }
    window.location.assign("/");
  }
  return (
    <span className="inline-flex flex-col gap-2">
      <button type="button" onClick={go} disabled={busy} className={`${btn.secondary} ${className}`}>
        {busy ? "Signing out…" : everywhere ? "Sign out of all devices" : "Sign out"}
      </button>
      {error && <span className="font-mono text-[11px] text-[#d58a8a]">{error}</span>}
    </span>
  );
}
