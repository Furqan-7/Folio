import { PLAN_LIMITS } from "@folio/shared";
import { Directory, File, Paths } from "expo-file-system";
import * as Network from "expo-network";
import { api } from "./api";
import { fileUrl } from "./config";
import { canDownloadMore } from "./limits";
import { readJson, writeJson } from "./store";
import type { BookDetail, ChapterText, ListenVoice, PublicUser } from "./types";

/**
 * Books saved on the phone for reading and listening without a connection. Each book is a folder
 * with the chapter texts, optional narration and a manifest.
 */

export interface DownloadedChapter {
  number: number;
  title: string;
  wordCount: number;
  text: string;
  audio: string | null;
  durationSec: number | null;
}

export interface DownloadManifest {
  bookId: string;
  slug: string;
  title: string;
  author: string;
  voiceId: string | null;
  bytes: number;
  savedAt: string;
  chapters: DownloadedChapter[];
}

export interface DownloadSettings {
  wifiOnly: boolean;
  includeAudio: boolean;
}

export class DownloadError extends Error {}

const root = () => {
  const d = new Directory(Paths.document, "downloads");
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
};
const bookDir = (slug: string) => new Directory(root(), slug.replace(/[^a-z0-9-]/gi, "_"));

export function listDownloads(): DownloadManifest[] {
  const out: DownloadManifest[] = [];
  let entries: ReturnType<Directory["list"]>;
  try {
    entries = root().list();
  } catch {
    return out; // No file system (the web preview).
  }
  for (const entry of entries) {
    if (!(entry instanceof Directory)) continue;
    const m = new File(entry, "manifest.json");
    if (!m.exists) continue;
    try {
      out.push(JSON.parse(m.textSync()) as DownloadManifest);
    } catch {
      // A half-written download: ignored here, removed when the book is downloaded again.
    }
  }
  return out.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function getDownload(slug: string): DownloadManifest | null {
  try {
    const m = new File(bookDir(slug), "manifest.json");
    if (!m.exists) return null;
    return JSON.parse(m.textSync()) as DownloadManifest;
  } catch {
    return null;
  }
}

export async function readDownloadedChapter(slug: string, ch: DownloadedChapter): Promise<string> {
  return new File(bookDir(slug), ch.text).text();
}

export function downloadedAudioUri(slug: string, ch: DownloadedChapter): string | null {
  return ch.audio ? new File(bookDir(slug), ch.audio).uri : null;
}

export function removeDownload(slug: string) {
  const d = bookDir(slug);
  if (d.exists) d.delete();
}

export function downloadSettings(): DownloadSettings {
  return readJson<DownloadSettings>("download-settings", { wifiOnly: true, includeAudio: false });
}

export async function saveDownloadSettings(next: DownloadSettings) {
  writeJson("download-settings", next);
  await api("/me/preferences/downloads", { method: "PUT", body: next }).catch(() => undefined);
}

export async function downloadBook(
  user: PublicUser,
  detail: BookDetail,
  onProgress: (done: number, total: number) => void,
): Promise<DownloadManifest> {
  const { book, chapters } = detail;
  const have = listDownloads().map((d) => d.slug);
  if (!canDownloadMore(user.plan, have, book.slug)) {
    throw new DownloadError(`Your plan keeps ${PLAN_LIMITS[user.plan].downloadBooks} books on a device. Remove one to make room.`);
  }
  const settings = downloadSettings();
  if (settings.wifiOnly) {
    const net = await Network.getNetworkStateAsync();
    if (net.type !== Network.NetworkStateType.WIFI && net.type !== Network.NetworkStateType.ETHERNET) {
      throw new DownloadError("Downloads are set to Wi-Fi only. Connect to Wi-Fi, or change this in Settings.");
    }
  }

  let voice: ListenVoice | null = null;
  if (settings.includeAudio && book.narratedVoices.length) {
    const { voices } = await api<{ voices: ListenVoice[] }>(`/books/${book.slug}/listen`);
    voice = voices.find((v) => !v.locked && v.tracks.length) ?? null;
  }

  const dir = bookDir(book.slug);
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true });
  const total = chapters.length + (voice?.tracks.length ?? 0);
  let done = 0;
  let bytes = 0;
  const saved: DownloadedChapter[] = [];
  try {
    for (const ch of chapters) {
      const { html } = await api<ChapterText>(`/books/${book.slug}/chapters/${ch.number}`);
      const f = new File(dir, `ch-${ch.number}.html`);
      f.create();
      f.write(html);
      bytes += f.size ?? html.length;
      const track = voice?.tracks.find((t) => t.chapter === ch.number) ?? null;
      let audio: string | null = null;
      onProgress(++done, total);
      if (track) {
        const url = fileUrl(track.audioUrl);
        if (url) {
          const file = await File.downloadFileAsync(url, new File(dir, `ch-${ch.number}.mp3`), { idempotent: true });
          bytes += file.size ?? 0;
          audio = file.name;
        }
        onProgress(++done, total);
      }
      saved.push({ number: ch.number, title: ch.title, wordCount: ch.wordCount, text: f.name, audio, durationSec: track?.durationSec ?? null });
    }
  } catch (e) {
    dir.delete();
    throw e instanceof DownloadError ? e : new DownloadError("The download stopped. Check your connection and try again.");
  }

  const manifest: DownloadManifest = {
    bookId: book.id,
    slug: book.slug,
    title: book.title,
    author: book.author.name,
    voiceId: voice?.id ?? null,
    bytes,
    savedAt: new Date().toISOString(),
    chapters: saved,
  };
  const m = new File(dir, "manifest.json");
  m.create();
  m.write(JSON.stringify(manifest));
  return manifest;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Where you stopped in a downloaded book, kept on the phone and synced when back online. */
export function offlinePosition(slug: string) {
  return readJson<{ chapter: number; position: number } | null>(`pos-${slug}`, null);
}
export function saveOfflinePosition(slug: string, chapter: number, position: number) {
  writeJson(`pos-${slug}`, { chapter, position });
}
