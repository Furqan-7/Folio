"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatBytes, listDownloads, offlineSupported, removeDownload, type DownloadManifest } from "../../lib/offline";

/** Books kept on this device, for the library page. Renders nothing when there are none. */
export function DeviceDownloads() {
  const [items, setItems] = useState<DownloadManifest[]>([]);
  useEffect(() => {
    if (offlineSupported()) void listDownloads().then(setItems);
  }, []);
  if (!items.length) return null;
  return (
    <section className="mb-12">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15.5px] font-medium tracking-[-0.01em] text-white">On this device</h2>
        <Link href="/settings#downloads" className="font-mono text-[10.5px] text-[#666] hover:text-white">
          Manage downloads
        </Link>
      </div>
      <ul className="mt-3 divide-y divide-[#191919] border-y border-[#191919]">
        {items.map((d) => (
          <li key={d.book.slug} className="flex items-center justify-between gap-3 py-3">
            <Link href={`/offline?book=${encodeURIComponent(d.book.slug)}`} className="min-w-0">
              <span className="block truncate text-[13.5px] text-white hover:underline">{d.book.title}</span>
              <span className="font-mono text-[10.5px] text-[#666]">
                {d.book.author} · {d.chapters.length} chapters{d.audio ? ` · narration (${d.audio.label})` : ""} · {formatBytes(d.bytes)}
              </span>
            </Link>
            <button
              type="button"
              onClick={async () => {
                await removeDownload(d.book.slug);
                setItems((xs) => xs.filter((x) => x.book.slug !== d.book.slug));
              }}
              className="shrink-0 text-[12px] text-[#8a8a8a] hover:text-white"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
