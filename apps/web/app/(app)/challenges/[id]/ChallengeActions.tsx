"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { btn } from "../../../components/site/ui";
import { api } from "../../../lib/client";
import { InviteLink as ClubInvite } from "../../clubs/[slug]/ClubActions";

export function JoinChallenge({ id, invite, signedIn }: { id: string; invite?: string; signedIn: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-2">
      <button
        type="button"
        disabled={busy}
        className={btn.primary}
        onClick={async () => {
          if (!signedIn) return router.push(`/signin?next=${encodeURIComponent(`/challenges/${id}${invite ? `?invite=${invite}` : ""}`)}`);
          setBusy(true);
          const res = await api(`/challenges/${id}/join`, { body: { invite } });
          setBusy(false);
          if (!res.ok) return setErr(res.error);
          router.replace(`/challenges/${id}`);
          router.refresh();
        }}
      >
        {busy ? "Joining…" : "Join the challenge"}
      </button>
      {err && <span className="font-mono text-[11px] text-[#d58a8a]">{err}</span>}
    </span>
  );
}

export function LeaveChallenge({ id, owner }: { id: string; owner: boolean }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={btn.text}
      onClick={async () => {
        if (!window.confirm(owner ? "Delete this challenge for everyone?" : "Leave this challenge?")) return;
        const res = await api(owner ? `/challenges/${id}` : `/challenges/${id}/members/me`, { method: "DELETE" });
        if (res.ok) {
          router.push("/challenges");
          router.refresh();
        }
      }}
    >
      {owner ? "Delete challenge" : "Leave"}
    </button>
  );
}

/** The same copyable link as a club's, pointed at the challenge. */
export function ChallengeInvite({ id, code }: { id: string; code: string }) {
  return <ClubInvite slug={id} code={code} base="/challenges" />;
}
