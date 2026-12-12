"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "../../../components/books/BookCard";
import { inputBase } from "../../../components/forms/styles";
import { btn } from "../../../components/site/ui";
import { api } from "../../../lib/client";
import type { Bookmark, Highlight, WithBook } from "../../../lib/library";
import { HIGHLIGHT_SWATCH } from "../../../read/[slug]/highlights";
import { quoteCard, ShareDialog } from "../../../components/share/ShareDialog";

type H = Highlight & WithBook;
type B = Bookmark & WithBook;

export function Notes({ highlights: initialH, bookmarks: initialB }: { highlights: H[]; bookmarks: B[] }) {
  const [tab, setTab] = useState<"highlights" | "bookmarks">("highlights");
  const [hl, setHl] = useState(initialH);
  const [bm, setBm] = useState(initialB);
  const [q, setQ] = useState("");
  const [book, setBook] = useState("");
  const [error, setError] = useState<string | null>(null);

  const books = useMemo(() => {
    const m = new Map<string, string>();
    for (const x of [...initialH, ...initialB]) m.set(x.bookSlug, x.bookTitle);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [initialH, initialB]);

  const needle = q.trim().toLowerCase();
  const shownH = hl.filter((h) => (!book || h.bookSlug === book) && (!needle || h.quote.toLowerCase().includes(needle) || h.note?.toLowerCase().includes(needle)));
  const shownB = bm.filter((b) => (!book || b.bookSlug === book) && (!needle || b.excerpt.toLowerCase().includes(needle)));

  async function saveNote(id: string, note: string) {
    const res = await api<{ highlight: Highlight }>(`/me/highlights/${id}`, { method: "PATCH", body: { note: note.trim() || null } });
    if (!res.ok) return setError(res.error);
    setHl((list) => list.map((h) => (h.id === id ? { ...h, note: res.data.highlight.note } : h)));
  }
  async function removeH(id: string) {
    const res = await api(`/me/highlights/${id}`, { method: "DELETE" });
    if (!res.ok) return setError(res.error);
    setHl((list) => list.filter((h) => h.id !== id));
  }
  async function removeB(id: string) {
    const res = await api(`/me/bookmarks/${id}`, { method: "DELETE" });
    if (!res.ok) return setError(res.error);
    setBm((list) => list.filter((b) => b.id !== id));
  }

  function exportMarkdown() {
    const byBook = new Map<string, H[]>();
    for (const h of shownH) byBook.set(h.bookTitle, [...(byBook.get(h.bookTitle) ?? []), h]);
    const md = [...byBook.entries()]
      .map(
        ([title, list]) =>
          `# ${title}\n${list[0]!.author}\n\n` +
          list
            .sort((a, b) => a.chapterNumber - b.chapterNumber || a.start - b.start)
            .map((h) => `> ${h.quote.replace(/\n+/g, " ")}\n\n— ${h.chapterTitle}${h.note ? `\n\n${h.note}` : ""}`)
            .join("\n\n---\n\n"),
      )
      .join("\n\n\n");
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "folio-highlights.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mt-9">
      <div className="flex flex-col gap-4 border-b border-[#191919] md:flex-row md:items-end md:justify-between">
        <nav className="flex gap-1">
          {(["highlights", "bookmarks"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={`-mb-px flex items-center gap-2 border-b px-3 pb-3 text-[13px] capitalize ${tab === t ? "border-white text-white" : "border-transparent text-[#8a8a8a] hover:text-white"}`}
            >
              {t}
              <span className="font-mono text-[10.5px] text-[#555]">{t === "highlights" ? hl.length : bm.length}</span>
            </button>
          ))}
        </nav>
        <div className="flex gap-3 pb-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your notes" aria-label="Search your notes" className={`h-[36px] w-full md:w-[220px] ${inputBase}`} />
          {books.length > 1 && (
            <select value={book} onChange={(e) => setBook(e.target.value)} aria-label="Book" className={`h-[36px] w-[160px] ${inputBase}`}>
              <option value="">All books</option>
              {books.map(([slug, title]) => (
                <option key={slug} value={slug}>
                  {title}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      {error && <p className="mt-4 font-mono text-[11px] text-[#d58a8a]">{error}</p>}

      {tab === "highlights" && (
        <div className="mt-8">
          {shownH.length === 0 ? (
            <EmptyState title={hl.length ? "Nothing matches" : "No highlights yet"}>
              {hl.length ? "Try other words." : "Select words while reading and pick a colour. They show up here, with any note you add."}
            </EmptyState>
          ) : (
            <>
              <div className="mb-6 flex justify-end">
                <button type="button" onClick={exportMarkdown} className={btn.secondary}>
                  Export as Markdown
                </button>
              </div>
              <ul className="space-y-4">
                {shownH.map((h) => (
                  <HighlightItem key={h.id} h={h} onSave={saveNote} onDelete={removeH} />
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {tab === "bookmarks" && (
        <div className="mt-8">
          {shownB.length === 0 ? (
            <EmptyState title={bm.length ? "Nothing matches" : "No bookmarks yet"}>
              {bm.length ? "Try other words." : "Tap the bookmark in the reader to mark a page."}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-[#191919] border-y border-[#191919]">
              {shownB.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-4 py-4">
                  <Link href={`/read/${b.bookSlug}?ch=${b.chapterNumber}&at=${b.position}`} className="min-w-0">
                    <p className="truncate text-[13.5px] text-white">{b.excerpt || b.chapterTitle}</p>
                    <p className="mt-1 font-mono text-[10.5px] text-[#666]">
                      {b.bookTitle} · {b.chapterTitle}
                    </p>
                  </Link>
                  <button type="button" onClick={() => removeB(b.id)} className="shrink-0 text-[12px] text-[#8a8a8a] hover:text-white">
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function HighlightItem({ h, onSave, onDelete }: { h: H; onSave: (id: string, note: string) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(h.note ?? "");
  const [sharing, setSharing] = useState(false);
  const draw = useMemo(() => quoteCard(h.quote, h.bookTitle, h.author), [h.quote, h.bookTitle, h.author]);
  return (
    <li className="rounded-[10px] border border-[#232323] bg-[#141414] p-5">
      <div className="flex gap-4">
        <span className="mt-1 w-[3px] shrink-0 self-stretch rounded-full" style={{ background: HIGHLIGHT_SWATCH[h.color] }} />
        <div className="min-w-0 flex-1">
          <blockquote className="font-serif text-[15px] leading-6 text-[#e8e8e8]">{h.quote}</blockquote>
          {editing ? (
            <div className="mt-3">
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={5000} aria-label="Note" className={`w-full py-2 ${inputBase}`} autoFocus />
              <div className="mt-2 flex gap-3">
                <button
                  type="button"
                  className={btn.secondary}
                  onClick={async () => {
                    await onSave(h.id, note);
                    setEditing(false);
                  }}
                >
                  Save note
                </button>
                <button type="button" className={btn.text} onClick={() => setEditing(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            h.note && <p className="mt-3 whitespace-pre-line text-[13px] leading-5 text-[#a9a9a9]">{h.note}</p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href={`/read/${h.bookSlug}?ch=${h.chapterNumber}&at=${h.start}`} className="font-mono text-[10.5px] text-[#666] hover:text-white">
              {h.bookTitle} · {h.chapterTitle}
            </Link>
            {!editing && (
              <button type="button" onClick={() => setEditing(true)} className="text-[12px] text-[#8a8a8a] hover:text-white">
                {h.note ? "Edit note" : "Add note"}
              </button>
            )}
            <button type="button" onClick={() => setSharing(true)} className="text-[12px] text-[#8a8a8a] hover:text-white">
              Share as image
            </button>
            <button type="button" onClick={() => onDelete(h.id)} className="text-[12px] text-[#8a8a8a] hover:text-white">
              Delete
            </button>
          </div>
        </div>
      </div>
      {sharing && (
        <ShareDialog
          title="Share this highlight"
          draw={draw}
          filename={`folio-${h.bookSlug}`}
          feature="share_card"
          bookId={h.bookId}
          text={`From ${h.bookTitle} by ${h.author}, on Folio`}
          onClose={() => setSharing(false)}
        />
      )}
    </li>
  );
}
