"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn } from "../../../components/site/ui";
import { api } from "../../../lib/client";
import type { SocialState } from "../../../lib/types";

export function FollowButton({ username, initial, signedIn }: { username: string; initial: SocialState; signedIn: boolean }) {
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  async function toggle() {
    if (!signedIn) return router.push(`/signin?next=${encodeURIComponent(`/u/${username}`)}`);
    setBusy(true);
    setErr(null);
    const res = await api<{ social: SocialState }>(`/users/${encodeURIComponent(username)}/follow`, { method: s.youFollow ? "DELETE" : "POST" });
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    setS(res.data.social);
    router.refresh();
  }
  return (
    <span className="inline-flex flex-col items-start gap-1.5">
      <button type="button" onClick={toggle} disabled={busy} aria-pressed={s.youFollow} className={`${s.youFollow ? btn.secondary : btn.primary} min-w-[104px]`}>
        {busy ? "One moment…" : s.youFollow ? "Following" : s.followsYou ? "Follow back" : "Follow"}
      </button>
      {err && <span className="font-mono text-[11px] text-[#d58a8a]">{err}</span>}
    </span>
  );
}
