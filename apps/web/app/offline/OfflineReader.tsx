"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mark, Wordmark } from "../components/site/brand/Marks";
import { formatBytes, getDownload, listDownloads, offlinePosition, offlineSupported, saveOfflinePosition, type DownloadManifest } from "../lib/offline";
import { useReadingSession } from "../lib/sessions";

export function OfflineReader() {
  const q = useSearchParams();
  // This page is static and may be served for any /offline?book=… URL from the cache, so nothing
  // that depends on the URL or the device is rendered until it is running in the browser.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const slug = mounted ? q.get("book") : null;
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-[#191919] bg-[#0f0f0f]/90 backdrop-blur">
        <div className="mx-auto flex h-[56px] max-w-[880px] items-center justify-between gap-4 px-6">
          <Link href={slug ? "/offline" : online ? "/library" : "/offline"} className="flex items-center gap-[9px]" aria-label={slug ? "All downloads" : "Folio"}>
            <Mark size={24} />
            <Wordmark />
          </Link>
          <span className={`rounded-full border px-2.5 py-[3px] font-mono text-[10.5px] ${online ? "border-[#2e2e2e] text-[#8a8a8a]" : "border-[#e8e8e8] text-white"}`}>
            {online ? "Online" : "Offline"}
          </span>
        </div>
      </header>
      {!mounted ? null : slug ? <Book slug={slug} /> : <List online={online} />}
    </div>
  );
}

function List({ online }: { online: boolean }) {
  const [items, setItems] = useState<DownloadManifest[] | null>(null);
  useEffect(() => {
    void listDownloads().then(setItems);
  }, []);
  return (
    <main className="mx-auto max-w-[880px] px-6 py-12">
      <h1 className="text-[30px] font-medium leading-[1.1] tracking-[-0.025em] text-white">
        Downloads<span className="text-[#a9a9a9]">, ready without a connection.</span>
      </h1>
      {!offlineSupported() ? (
        <p className="mt-6 text-[13.5px] text-[#8a8a8a]">This browser can&apos;t keep books for offline reading.</p>
      ) : items === null ? (
        <p className="mt-6 text-[13.5px] text-[#8a8a8a]">Loading…</p>
      ) : items.length === 0 ? (
        <p className="mt-6 max-w-[520px] text-[13.5px] leading-6 text-[#8a8a8a]">
          No books on this device yet. Open a book{online ? (
            <>
              {" "}in the{" "}
              <Link href="/library" className="text-white underline decoration-[#444] underline-offset-[3px]">
                library
              </Link>
            </>
          ) : null}{" "}
          and choose &ldquo;Download for offline&rdquo;.
        </p>
      ) : (
        <ul className="mt-8 divide-y divide-[#191919] border-y border-[#191919]">
          {items.map((d) => {
            const pos = offlinePosition(d.book.slug);
            return (
              <li key={d.book.slug}>
                <Link href={`/offline?book=${encodeURIComponent(d.book.slug)}`} className="flex items-center justify-between gap-4 py-4 hover:bg-[#121212]">
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] text-white">{d.book.title}</span>
                    <span className="font-mono text-[10.5px] text-[#666]">
                      {d.book.author} · {formatBytes(d.bytes)}
                      {d.audio ? " · with narration" : ""}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10.5px] text-[#8a8a8a]">{pos ? `Chapter ${pos.chapter}` : "Start"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

function Book({ slug }: { slug: string }) {
  const router = useRouter();
  const q = useSearchParams();
  const [m, setM] = useState<DownloadManifest | null | undefined>(undefined);
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [listening, setListening] = useState(false);
  const textLength = useRef(0);
  const fraction = useRef(0);

  useEffect(() => {
    void getDownload(slug).then(setM);
  }, [slug]);

  const saved = m ? offlinePosition(slug) : null;
  const asked = Number(q.get("ch"));
  const chapter = m ? (m.chapters.find((c) => c.number === (asked || saved?.chapter || 1)) ?? m.chapters[0]!) : null;

  useEffect(() => {
    if (!chapter) return;
    setHtml(null);
    setFailed(false);
    // The service worker answers from the downloaded copy.
    fetch(chapter.textUrl)
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then((t) => {
        setHtml(t);
        const div = document.createElement("div");
        div.innerHTML = t;
        textLength.current = div.textContent?.length ?? 0;
      })
      .catch(() => setFailed(true));
  }, [chapter]);

  // Back to where you were in this chapter.
  useEffect(() => {
    if (!html || !chapter) return;
    const pos = offlinePosition(slug);
    const f = pos && pos.chapter === chapter.number && !asked ? pos.fraction : 0;
    requestAnimationFrame(() => window.scrollTo({ top: f * (document.documentElement.scrollHeight - window.innerHeight) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);

  const onScroll = useCallback(() => {
    if (!chapter) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    fraction.current = max > 0 ? Math.min(1, window.scrollY / max) : 1;
    saveOfflinePosition(slug, chapter.number, fraction.current);
  }, [slug, chapter]);
  useEffect(() => {
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [onScroll]);

  // Time counts towards the streak; heartbeats wait on the device until there's a connection.
  useReadingSession({ bookId: m?.book.id ?? "", mode: "read", active: !!m && !!html && !listening, position: () => fraction.current * textLength.current, segment: chapter?.id });
  useReadingSession({ bookId: m?.book.id ?? "", mode: "listen", active: !!m && listening, segment: chapter?.id });

  // When online, also save the place to the account, so other devices pick it up.
  useEffect(() => {
    if (!m || !chapter) return;
    const t = setInterval(() => {
      if (!navigator.onLine) return;
      const before = m.chapters.filter((c) => c.number < chapter.number).reduce((a, c) => a + c.wordCount, 0);
      const total = m.chapters.reduce((a, c) => a + c.wordCount, 0) || 1;
      void fetch("/api/me/progress", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bookId: m.book.id, chapter: chapter.number, position: Math.round(fraction.current * textLength.current), percent: Math.min(100, ((before + fraction.current * chapter.wordCount) / total) * 100), mode: "read" }),
      }).catch(() => {});
    }, 15_000);
    return () => clearInterval(t);
  }, [m, chapter]);

  if (m === undefined) return <p className="px-6 py-12 text-center text-[13.5px] text-[#8a8a8a]">Loading…</p>;
  if (!m || !chapter) {
    return (
      <p className="px-6 py-12 text-center text-[13.5px] text-[#8a8a8a]">
        This book isn&apos;t on this device.{" "}
        <Link href="/offline" className="text-white underline">
          See downloads
        </Link>
      </p>
    );
  }
  const track = m.audio?.tracks.find((t) => t.chapter === chapter.number);
  const go = (n: number) => router.push(`/offline?book=${encodeURIComponent(slug)}&ch=${n}`);
  const idx = m.chapters.findIndex((c) => c.id === chapter.id);

  return (
    <main className="mx-auto max-w-[680px] px-6 pb-32 pt-10">
      <p className="text-center font-mono text-[10.5px] text-[#666]">
        {m.book.title} · Chapter {chapter.number} of {m.chapters.length}
      </p>
      <div className="mt-4 flex justify-center">
        <select value={chapter.number} onChange={(e) => go(Number(e.target.value))} aria-label="Chapter" className="h-[32px] max-w-full rounded-[7px] border border-[#2b2b2b] bg-[#141414] px-2 text-[12.5px] text-[#d6d6d6]">
          {m.chapters.map((c) => (
            <option key={c.id} value={c.number}>
              {c.number}. {c.title}
            </option>
          ))}
        </select>
      </div>
      {track && (
        <audio
          key={track.audioUrl}
          controls
          src={track.audioUrl}
          onPlay={() => setListening(true)}
          onPause={() => setListening(false)}
          onEnded={() => setListening(false)}
          className="mx-auto mt-6 w-full max-w-[420px]"
          aria-label={`Narration by ${m.audio!.label}`}
        />
      )}
      {failed ? (
        <p className="mt-16 text-center text-[13.5px] text-[#e3a9a9]">This chapter didn&apos;t download. Download the book again when you&apos;re online.</p>
      ) : html === null ? (
        <p className="mt-16 text-center text-[13.5px] text-[#8a8a8a]">Loading…</p>
      ) : (
        <article
          lang={m.book.language}
          className="reader-prose mt-10 font-serif text-[19px] leading-[1.75] text-[#d9d4cc] [&_h1]:mb-8 [&_h1]:text-center [&_h1]:text-[28px] [&_h2]:mb-8 [&_h2]:text-center [&_h2]:text-[26px] [&_p+p]:indent-[1.5em]"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}
      <nav className="mt-16 flex items-center justify-between border-t border-[#232323] pt-6" aria-label="Chapters">
        {idx > 0 ? (
          <button type="button" onClick={() => go(m.chapters[idx - 1]!.number)} className="text-[13px] text-[#a9a9a9] hover:text-white">
            ← {m.chapters[idx - 1]!.title}
          </button>
        ) : (
          <span />
        )}
        {idx < m.chapters.length - 1 && (
          <button type="button" onClick={() => go(m.chapters[idx + 1]!.number)} className="text-[13px] text-[#a9a9a9] hover:text-white">
            {m.chapters[idx + 1]!.title} →
          </button>
        )}
      </nav>
    </main>
  );
}
