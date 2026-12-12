import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { Bookmark, BookDetail, Highlight, UserBook } from "../../lib/library";
import { apiGet, requireMe } from "../../lib/server";
import type { Recap } from "./Companion";
import { Reader, type ReaderSettings } from "./Reader";

const API_URL = process.env.API_URL ?? "http://localhost:4000";
const WEB_URL = (process.env.WEB_URL ?? "http://localhost:3000").replace(/\/+$/, "");

export const metadata: Metadata = { robots: { index: false } };

/** Chapter text is a public, immutable file. In development it lives behind this site's /api proxy. */
async function chapterHtml(url: string): Promise<string | null> {
  const direct = url.startsWith(`${WEB_URL}/api/`) ? `${API_URL}${url.slice(WEB_URL.length + 4)}` : url;
  try {
    const res = await fetch(direct, { next: { revalidate: 86_400 } });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

export default async function ReadPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ch?: string; at?: string; listen?: string }> }) {
  const { slug } = await params;
  const q = await searchParams;
  const here = `/read/${slug}${q.ch ? `?ch=${q.ch}${q.at ? `&at=${q.at}` : ""}` : ""}`;
  await requireMe(here);
  const detail = await apiGet<BookDetail>(`/books/${encodeURIComponent(slug)}`);
  if (detail.status === 404) notFound();
  if (!detail.data) throw new Error("Book failed to load");
  const { book, chapters } = detail.data;
  if (chapters.length === 0) notFound();

  const [state, prefs, recap] = await Promise.all([
    apiGet<{ shelf: UserBook | null; highlights: Highlight[]; bookmarks: Bookmark[] }>(`/me/books/${book.id}/state`),
    apiGet<{ reader: ReaderSettings }>("/me/preferences"),
    // Only when opening the book where you left it, not when jumping to a chapter.
    q.ch ? Promise.resolve(null) : apiGet<Recap | { show: false }>(`/books/${encodeURIComponent(slug)}/recap`),
  ]);
  const shelf = state.data?.shelf ?? null;
  const asked = Number(q.ch);
  const number = Number.isInteger(asked) && asked >= 1 && asked <= chapters.length ? asked : Math.min(shelf?.lastChapter ?? 1, chapters.length);
  const chapter = chapters.find((c) => c.number === number) ?? chapters[0]!;
  // Resume where you were: an explicit ?at= wins, then your saved place if it's this chapter.
  const at = q.at !== undefined ? Math.max(0, Number(q.at) || 0) : shelf?.lastChapter === chapter.number && shelf.lastMode === "read" ? (shelf.lastPosition ?? 0) : 0;
  const html = await chapterHtml(chapter.textUrl);

  return (
    <Reader
      book={{ id: book.id, slug: book.slug, title: book.title, author: book.author.name, wordCount: book.wordCount, language: book.language }}
      autoListen={q.listen === "1"}
      recap={recap?.data && recap.data.show ? recap.data : null}
      chapters={chapters.map(({ id, number, title, wordCount }) => ({ id, number, title, wordCount }))}
      chapter={{ id: chapter.id, number: chapter.number, title: chapter.title, wordCount: chapter.wordCount }}
      html={html}
      at={at}
      shelf={shelf?.shelf ?? null}
      initialHighlights={state.data?.highlights ?? []}
      initialBookmarks={state.data?.bookmarks ?? []}
      initialSettings={prefs.data?.reader ?? null}
    />
  );
}
