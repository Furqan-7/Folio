"use client";
import Link from "next/link";
import { api } from "../../lib/client";
import { useEffect, useState } from "react";
import type { Plan } from "@folio/shared";
import { btn } from "../site/ui";
import { DownloadError, downloadBook, formatBytes, getDownload, offlineSupported, removeDownload, type DownloadManifest } from "../../lib/offline";

/** Keeps a book on this device for reading without a connection. */
export function DownloadButton({ slug, plan }: { slug: string; plan: Plan }) {
  const [state, setState] = useState<DownloadManifest | null | undefined>(undefined);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!offlineSupported()) return setState(null);
    void getDownload(slug).then(setState);
  }, [slug]);

  if (state === undefined || !offlineSupported()) return null;

  async function start() {
    setError(null);
    setProgress([0, 1]);
    try {
      const prefs = await fetch("/api/me/preferences", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null));
      const m = await downloadBook(slug, {
        plan,
        includeAudio: !!prefs?.downloads?.includeAudio,
        voiceId: prefs?.audio?.voiceId,
        onProgress: (d, t) => setProgress([d, t]),
      });
      setState(m);
      void api("/me/feature-events", { body: { feature: "download", bookId: m.book.id } });
    } catch (err) {
      setError(err instanceof DownloadError ? err.message : "The download stopped. Try again.");
    } finally {
      setProgress(null);
    }
  }

  if (progress) {
    const [d, t] = progress;
    return (
      <span className={`${btn.secondary} cursor-default gap-2 tabular-nums`} aria-live="polite">
        Downloading {t ? Math.round((d / t) * 100) : 0}%
      </span>
    );
  }
  if (state) {
    return (
      <span className="flex flex-wrap items-center gap-3">
        <Link href={`/offline?book=${encodeURIComponent(slug)}`} className={btn.secondary} title="Opens without a connection">
          On this device · {formatBytes(state.bytes)}
        </Link>
        <button
          type="button"
          onClick={async () => {
            await removeDownload(slug);
            setState(null);
          }}
          className="text-[12px] text-[#8a8a8a] underline decoration-[#444] underline-offset-[3px] hover:text-white"
        >
          Remove download
        </button>
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-2">
      <button type="button" onClick={start} className={btn.secondary}>
        Download for offline
      </button>
      {error && <span className="max-w-[320px] text-[12px] leading-5 text-[#e3a9a9]">{error}</span>}
    </span>
  );
}
