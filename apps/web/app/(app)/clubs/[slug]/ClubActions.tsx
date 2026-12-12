"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormAlert } from "../../../components/forms/Fields";
import { inputBase } from "../../../components/forms/styles";
import { btn } from "../../../components/site/ui";
import { api } from "../../../lib/client";

export function JoinClub({ slug, invite, signedIn }: { slug: string; invite?: string; signedIn: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const here = `/clubs/${slug}${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`;
  return (
    <span className="inline-flex flex-col gap-2">
      <button
        type="button"
        disabled={busy}
        className={btn.primary}
        onClick={async () => {
          if (!signedIn) return router.push(`/signin?next=${encodeURIComponent(here)}`);
          setBusy(true);
          const res = await api(`/clubs/${slug}/join`, { body: { invite } });
          setBusy(false);
          if (!res.ok) return setErr(res.error);
          router.replace(`/clubs/${slug}`);
          router.refresh();
        }}
      >
        {busy ? "Joining…" : "Join the club"}
      </button>
      {err && <span className="font-mono text-[11px] text-[#d58a8a]">{err}</span>}
    </span>
  );
}

export function InviteLink({ slug, code, base = "/clubs" }: { slug: string; code: string; base?: string }) {
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState("");
  return (
    <div className="flex items-center gap-2">
      <input
        readOnly
        value={url || `${base}/${slug}?invite=${code}`}
        onFocus={(e) => {
          setUrl(`${window.location.origin}${base}/${slug}?invite=${code}`);
          e.target.select();
        }}
        aria-label="Invite link"
        className={`${inputBase} h-[34px] min-w-0 flex-1 font-mono text-[11.5px]`}
      />
      <button
        type="button"
        className={`${btn.secondary} h-[34px]`}
        onClick={async () => {
          await navigator.clipboard.writeText(`${window.location.origin}${base}/${slug}?invite=${code}`).catch(() => undefined);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function PostForm({ slug, chapterCount, myChapter }: { slug: string; chapterCount: number | null; myChapter: number | null }) {
  const [text, setText] = useState("");
  const [chapter, setChapter] = useState<string>(myChapter ? String(myChapter) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const res = await api(`/clubs/${slug}/posts`, { body: { text, chapter: chapter ? Number(chapter) : null } });
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    setText("");
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="rounded-[12px] border border-[#232323] bg-[#141414] p-4">
      <label htmlFor="post" className="sr-only">
        Your post
      </label>
      <textarea id="post" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000} required placeholder="What do you think so far?" className={`${inputBase} w-full py-2.5 leading-5`} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        {chapterCount ? (
          <label className="flex items-center gap-2 text-[12.5px] text-[#8a8a8a]">
            About chapter
            <select value={chapter} onChange={(e) => setChapter(e.target.value)} className={`${inputBase} h-[32px] text-[12.5px]`}>
              <option value="">No chapter (no spoilers)</option>
              {Array.from({ length: chapterCount }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span />
        )}
        <button type="submit" disabled={busy} className={btn.primary}>
          {busy ? "Posting…" : "Post"}
        </button>
      </div>
      <p className="mt-2 font-mono text-[10.5px] text-[#666]">Members who haven't reached the chapter see this post hidden until they do.</p>
      {err && (
        <div className="mt-3">
          <FormAlert>{err}</FormAlert>
        </div>
      )}
    </form>
  );
}

export function DeletePost({ slug, id }: { slug: string; id: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="font-mono text-[10.5px] text-[#666] hover:text-white"
      onClick={async () => {
        if (!window.confirm("Remove this post?")) return;
        const res = await api(`/clubs/${slug}/posts/${id}`, { method: "DELETE" });
        if (res.ok) router.refresh();
      }}
    >
      Remove
    </button>
  );
}

export function LeaveOrDelete({ slug, owner }: { slug: string; owner: boolean }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-2">
      <span className="flex flex-wrap gap-3">
        {owner && (
          <button
            type="button"
            className={btn.text}
            onClick={async () => {
              const res = await api(`/clubs/${slug}`, { method: "PATCH", body: { newInvite: true } });
              if (!res.ok) return setErr(res.error);
              router.refresh();
            }}
          >
            New invite link
          </button>
        )}
        <button
          type="button"
          className={btn.text}
          onClick={async () => {
            if (!window.confirm(owner ? "Delete this club and its discussion for everyone?" : "Leave this club?")) return;
            const res = await api(owner ? `/clubs/${slug}` : `/clubs/${slug}/members/me`, { method: "DELETE" });
            if (!res.ok) return setErr(res.error);
            router.push("/clubs");
            router.refresh();
          }}
        >
          {owner ? "Delete club" : "Leave club"}
        </button>
      </span>
      {err && <span className="font-mono text-[11px] text-[#d58a8a]">{err}</span>}
    </span>
  );
}
