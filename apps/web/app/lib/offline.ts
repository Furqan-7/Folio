"use client";
import { PLAN_LIMITS, type Plan } from "@folio/shared";

/**
 * Downloads for offline reading. Files go into Cache Storage, where the service worker (public/sw.js)
 * serves them when there's no connection. Each book also gets a small manifest so the offline page
 * can list and open it.
 */

export const BOOKS_CACHE = "folio-books-v1";
const STATIC_CACHE = "folio-static-v1";
const MANIFEST_PREFIX = "/__folio/downloads/";

export interface DownloadManifest {
  book: { id: string; slug: string; title: string; author: string; coverUrl: string | null; language: string };
  chapters: { id: string; number: number; title: string; wordCount: number; textUrl: string }[];
  audio: { voiceId: string; label: string; tracks: { chapter: number; audioUrl: string; timestampsUrl: string; durationSec: number }[] } | null;
  bytes: number;
  downloadedAt: string;
}

export const offlineSupported = () => typeof window !== "undefined" && "caches" in window && "serviceWorker" in navigator;

const manifestUrl = (slug: string) => `${location.origin}${MANIFEST_PREFIX}${encodeURIComponent(slug)}.json`;

export async function listDownloads(): Promise<DownloadManifest[]> {
  if (!offlineSupported()) return [];
  const cache = await caches.open(BOOKS_CACHE);
  const keys = (await cache.keys()).filter((r) => new URL(r.url).pathname.startsWith(MANIFEST_PREFIX));
  const all = await Promise.all(keys.map(async (k) => (await (await cache.match(k))?.json()) as DownloadManifest));
  return all.filter(Boolean).sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt));
}

export async function getDownload(slug: string): Promise<DownloadManifest | null> {
  if (!offlineSupported()) return null;
  const res = await (await caches.open(BOOKS_CACHE)).match(manifestUrl(slug));
  return res ? ((await res.json()) as DownloadManifest) : null;
}

export class DownloadError extends Error {}

/** Keeps the offline page and its scripts, so it opens with no connection. */
async function cacheOfflinePage() {
  const res = await fetch("/offline", { credentials: "same-origin" });
  if (!res.ok) return;
  const html = await res.clone().text();
  const cache = await caches.open(STATIC_CACHE);
  await cache.put("/offline", res);
  const assets = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]!);
  await Promise.all([...new Set(assets)].map((a) => cache.add(a).catch(() => {})));
}

export async function downloadBook(
  slug: string,
  opts: { plan: Plan; includeAudio: boolean; voiceId?: string; onProgress?: (done: number, total: number) => void },
): Promise<DownloadManifest> {
  if (!offlineSupported()) throw new DownloadError("This browser can't keep books for offline reading.");
  const limit = PLAN_LIMITS[opts.plan].downloadBooks;
  const existing = await listDownloads();
  if (limit !== null && !existing.some((d) => d.book.slug === slug) && existing.length >= limit) {
    throw new DownloadError(`The free plan keeps ${limit} books on a device at once. Remove one, or go Premium for no limit.`);
  }
  await navigator.serviceWorker.register("/sw.js");

  const detail = await fetch(`/api/books/${encodeURIComponent(slug)}`, { credentials: "same-origin" });
  if (!detail.ok) throw new DownloadError("Couldn't reach Folio. Check your connection and try again.");
  const { book, chapters } = (await detail.json()) as {
    book: { id: string; slug: string; title: string; coverUrl: string | null; language: string; author: { name: string } };
    chapters: DownloadManifest["chapters"];
  };

  let audio: DownloadManifest["audio"] = null;
  if (opts.includeAudio) {
    const listen = await fetch(`/api/books/${encodeURIComponent(slug)}/listen`, { credentials: "same-origin" });
    if (listen.ok) {
      const { voices } = (await listen.json()) as { voices: { id: string; label: string; locked: boolean; tracks: NonNullable<DownloadManifest["audio"]>["tracks"] }[] };
      const usable = voices.filter((v) => !v.locked && v.tracks.length);
      const v = usable.find((x) => x.id === opts.voiceId) ?? usable[0];
      if (v) audio = { voiceId: v.id, label: v.label, tracks: v.tracks };
    }
  }

  const urls = [
    ...chapters.map((c) => c.textUrl),
    ...(book.coverUrl ? [book.coverUrl] : []),
    ...(audio?.tracks.flatMap((t) => [t.audioUrl, t.timestampsUrl]) ?? []),
  ];
  const cache = await caches.open(BOOKS_CACHE);
  let bytes = 0;
  let done = 0;
  opts.onProgress?.(0, urls.length);
  // A few at a time: fast, without flooding the connection.
  const queue = [...urls];
  const work = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      const res = await fetch(url, { mode: "cors", credentials: url.startsWith(location.origin) ? "same-origin" : "omit" }).catch(() => null);
      if (!res || !res.ok) throw new DownloadError("Part of the book didn't download. Check your connection and try again.");
      const blob = await res.blob();
      bytes += blob.size;
      await cache.put(url, new Response(blob, { headers: { "content-type": res.headers.get("content-type") ?? "application/octet-stream" } }));
      opts.onProgress?.(++done, urls.length);
    }
  };
  try {
    await Promise.all([work(), work(), work(), work()]);
  } catch (err) {
    await Promise.all(urls.map((u) => cache.delete(u)));
    throw err;
  }

  const manifest: DownloadManifest = {
    book: { id: book.id, slug: book.slug, title: book.title, author: book.author.name, coverUrl: book.coverUrl, language: book.language },
    chapters: chapters.map(({ id, number, title, wordCount, textUrl }) => ({ id, number, title, wordCount, textUrl })),
    audio,
    bytes,
    downloadedAt: new Date().toISOString(),
  };
  await cache.put(manifestUrl(slug), new Response(JSON.stringify(manifest), { headers: { "content-type": "application/json" } }));
  await cacheOfflinePage().catch(() => {});
  return manifest;
}

export async function removeDownload(slug: string) {
  const m = await getDownload(slug);
  if (!m) return;
  const cache = await caches.open(BOOKS_CACHE);
  const urls = [...m.chapters.map((c) => c.textUrl), ...(m.book.coverUrl ? [m.book.coverUrl] : []), ...(m.audio?.tracks.flatMap((t) => [t.audioUrl, t.timestampsUrl]) ?? [])];
  await Promise.all(urls.map((u) => cache.delete(u)));
  await cache.delete(manifestUrl(slug));
}

export async function clearDownloads() {
  if (!offlineSupported()) return;
  await caches.delete(BOOKS_CACHE);
}

export function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

/** Progress for downloaded books is kept on the device and sent when back online. */
const POS_KEY = (slug: string) => `folio:offline-pos:${slug}`;
export function offlinePosition(slug: string): { chapter: number; fraction: number } | null {
  try {
    return JSON.parse(localStorage.getItem(POS_KEY(slug)) ?? "null");
  } catch {
    return null;
  }
}
export function saveOfflinePosition(slug: string, chapter: number, fraction: number) {
  try {
    localStorage.setItem(POS_KEY(slug), JSON.stringify({ chapter, fraction }));
  } catch {
    // ignore
  }
}
