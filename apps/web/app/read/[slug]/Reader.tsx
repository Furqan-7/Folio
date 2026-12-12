"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PlayerBar } from "../../components/player/PlayerBar";
import { usePlayer } from "../../components/player/PlayerProvider";
import { useReadingSession } from "../../lib/sessions";
import { api } from "../../lib/client";
import { duration, WORDS_PER_MINUTE, type Bookmark, type Highlight, type HighlightColor, type Shelf } from "../../lib/library";
import { blockAt, blocks, HIGHLIGHT_SWATCH, offsetAtY, offsetOf, rangeFor, singleWord, wrapRange } from "./highlights";
import { CompanionPanel, RecapCard, type CompanionTab, type ExplainRequest, type Recap } from "./Companion";
import { Dictionary } from "./Dictionary";
import { SettingsPanel, THEMES } from "./SettingsPanel";

export interface ReaderSettings {
  theme: "light" | "sepia" | "dark";
  font: "serif" | "sans" | "mono";
  fontSize: number;
  lineHeight: number;
  width: number;
}
const DEFAULTS: ReaderSettings = { theme: "dark", font: "serif", fontSize: 19, lineHeight: 1.7, width: 66 };
const FONT_STACK: Record<ReaderSettings["font"], string> = {
  serif: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Times New Roman", serif',
  sans: "var(--font-sans)",
  mono: "var(--font-mono)",
};
const COLORS: HighlightColor[] = ["yellow", "green", "blue", "pink", "grey"];
const BAR = 56;

interface ChapterInfo {
  id: string;
  number: number;
  title: string;
  wordCount: number;
}

type Popover =
  | { kind: "selection"; x: number; y: number; start: number; end: number; quote: string; word: string | null }
  | { kind: "highlight"; x: number; y: number; id: string }
  | { kind: "note"; id: string }
  | { kind: "define"; word: string }
  | null;

export function Reader({
  book,
  chapters,
  chapter,
  html,
  at,
  shelf,
  initialHighlights,
  initialBookmarks,
  initialSettings,
  autoListen = false,
  recap = null,
}: {
  book: { id: string; slug: string; title: string; author: string; wordCount: number; language: string };
  autoListen?: boolean;
  recap?: Recap | null;
  chapters: ChapterInfo[];
  chapter: ChapterInfo;
  html: string | null;
  at: number;
  shelf: Shelf | null;
  initialHighlights: Highlight[];
  initialBookmarks: Bookmark[];
  initialSettings: ReaderSettings | null;
}) {
  const router = useRouter();
  const player = usePlayer();
  const listening = player.session?.book.id === book.id;
  const listeningRef = useRef(false);
  listeningRef.current = listening && (player.playing || player.loading);
  const root = useRef<HTMLDivElement>(null);
  const blockList = useRef<HTMLElement[]>([]);
  const [settings, setSettings] = useState<ReaderSettings>(initialSettings ?? DEFAULTS);
  const [highlights, setHighlights] = useState(initialHighlights);
  const [bookmarks, setBookmarks] = useState(initialBookmarks);
  const [panel, setPanel] = useState<"contents" | "settings" | "companion" | null>(null);
  const [companionTab, setCompanionTab] = useState<CompanionTab>("ask");
  const [explain, setExplain] = useState<ExplainRequest | null>(null);
  const [showRecap, setShowRecap] = useState(!!recap);
  const [pop, setPop] = useState<Popover>(null);
  const [barsHidden, setBarsHidden] = useState(false);
  const [fraction, setFraction] = useState(0);
  const [topOffset, setTopOffset] = useState(at);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(shelf === "finished");

  const theme = THEMES[settings.theme];
  const index = chapters.findIndex((c) => c.id === chapter.id);
  const prev = chapters[index - 1];
  const next = chapters[index + 1];
  const wordsBefore = useMemo(() => chapters.slice(0, index).reduce((n, c) => n + c.wordCount, 0), [chapters, index]);
  const total = Math.max(1, chapters.reduce((n, c) => n + c.wordCount, 0));
  const percent = Math.min(100, ((wordsBefore + fraction * chapter.wordCount) / total) * 100);
  const chapterLeft = (1 - fraction) * chapter.wordCount;
  const bookLeft = total - (wordsBefore + fraction * chapter.wordCount);
  const chapterHighlights = useMemo(() => highlights.filter((h) => h.chapterId === chapter.id), [highlights, chapter.id]);

  // ─── Render the chapter and its highlights ───────────────────────────
  const paint = useCallback(() => {
    const el = root.current;
    if (!el) return;
    el.innerHTML = html ?? "";
    for (const h of [...chapterHighlights].sort((a, b) => a.start - b.start)) {
      wrapRange(el, h.start, h.end, { "data-hl": h.id, "data-color": h.color, class: "folio-hl" });
    }
    blockList.current = blocks(el);
  }, [html, chapterHighlights]);

  useLayoutEffect(() => {
    paint();
  }, [paint]);

  // On a new chapter, go to the saved place (or the top).
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const target = at > 0 ? blockAt(el, at) : null;
    if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - BAR - 16 });
    else window.scrollTo({ top: 0 });
    setTopOffset(at);
    setPop(null);
    setPanel(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the chapter changes
  }, [chapter.id]);

  // ─── Progress ────────────────────────────────────────────────────────
  const saved = useRef({ position: -1, chapter: -1 });
  const latest = useRef({ position: at, percent: 0 });

  const save = useCallback(
    (keepalive = false) => {
      const { position, percent } = latest.current;
      if (listeningRef.current) return;
      if (saved.current.position === position && saved.current.chapter === chapter.number) return;
      saved.current = { position, chapter: chapter.number };
      const body = JSON.stringify({ bookId: book.id, chapter: chapter.number, position, percent: Math.round(percent * 10) / 10, mode: "read" });
      fetch("/api/me/progress", { method: "PUT", headers: { "content-type": "application/json" }, body, keepalive, credentials: "same-origin" }).catch(() => {
        saved.current.position = -1;
      });
    },
    [book.id, chapter.number],
  );

  // Reading time for the streak and stats. Listening time is counted by the player.
  useReadingSession({ bookId: book.id, mode: "read", active: !listening, position: () => latest.current.position, segment: chapter.id });

  useEffect(() => {
    let lastY = window.scrollY;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const measure = () => {
      frame = 0;
      const el = root.current;
      if (!el) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const f = max <= 0 ? 1 : Math.min(1, Math.max(0, window.scrollY / max));
      setFraction(f);
      latest.current.percent = Math.min(100, ((wordsBefore + f * chapter.wordCount) / total) * 100);
      const { offset } = offsetAtY(el, blockList.current, BAR + 28);
      setTopOffset(offset);
      latest.current.position = f >= 0.999 ? (el.textContent?.length ?? offset) : offset;
      const y = window.scrollY;
      if (Math.abs(y - lastY) > 6) setBarsHidden(y > lastY && y > 120 && !listeningRef.current);
      lastY = y;
      clearTimeout(timer);
      timer = setTimeout(() => save(), 1500);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    save();
    const onHide = () => {
      if (document.visibilityState === "hidden") save(true);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      save(true);
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
  }, [save, chapter.id, chapter.wordCount, wordsBefore, total]);

  // ─── Settings ────────────────────────────────────────────────────────
  const firstSettings = useRef(true);
  useEffect(() => {
    if (firstSettings.current) {
      firstSettings.current = false;
      return;
    }
    const t = setTimeout(() => {
      api("/me/preferences/reader", { method: "PUT", body: settings }).then((r) => !r.ok && setError("Couldn't save your reading settings. They apply on this device for now."));
    }, 600);
    return () => clearTimeout(t);
  }, [settings]);

  // Keep the place when text reflows.
  const reflowTo = useRef<number | null>(null);
  const changeSettings = (s: ReaderSettings) => {
    reflowTo.current = topOffset;
    setSettings(s);
  };
  useLayoutEffect(() => {
    const el = root.current;
    if (reflowTo.current === null || !el) return;
    const target = blockAt(el, reflowTo.current);
    reflowTo.current = null;
    if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - BAR - 16 });
  }, [settings]);

  // ─── Selection → toolbar ─────────────────────────────────────────────
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const el = root.current;
        const sel = window.getSelection();
        if (!el || !sel || sel.isCollapsed || sel.rangeCount === 0) {
          setPop((p) => (p?.kind === "selection" ? null : p));
          return;
        }
        const range = sel.getRangeAt(0);
        if (!el.contains(range.commonAncestorContainer)) return;
        const start = offsetOf(el, range.startContainer, range.startOffset);
        const end = offsetOf(el, range.endContainer, range.endOffset);
        const quote = range.toString();
        if (end <= start || !quote.trim()) return;
        const rect = range.getBoundingClientRect();
        setPop({ kind: "selection", x: rect.left + rect.width / 2, y: rect.top, start, end, quote, word: singleWord(quote) });
      }, 220);
    };
    document.addEventListener("selectionchange", check);
    return () => {
      document.removeEventListener("selectionchange", check);
      clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    if (!pop || pop.kind === "note" || pop.kind === "define") return;
    const close = () => setPop(null);
    window.addEventListener("scroll", close, { passive: true, once: true });
    return () => window.removeEventListener("scroll", close);
  }, [pop]);

  function onContentClick(e: React.MouseEvent) {
    const mark = (e.target as HTMLElement).closest<HTMLElement>("mark[data-hl]");
    if (!mark || !window.getSelection()?.isCollapsed) return;
    const rect = mark.getBoundingClientRect();
    setPop({ kind: "highlight", x: rect.left + rect.width / 2, y: rect.top, id: mark.dataset.hl! });
  }

  async function addHighlight(color: HighlightColor, thenNote = false) {
    if (pop?.kind !== "selection") return;
    const { start, end, quote } = pop;
    window.getSelection()?.removeAllRanges();
    setPop(null);
    const res = await api<{ highlight: Highlight }>("/me/highlights", {
      body: { bookId: book.id, chapterId: chapter.id, start, end, color, quote: quote.slice(0, 3000), note: null },
    });
    if (!res.ok) return setError(res.error);
    setHighlights((list) => [...list, res.data.highlight]);
    if (thenNote) setPop({ kind: "note", id: res.data.highlight.id });
  }

  async function updateHighlight(id: string, patch: { color?: HighlightColor; note?: string | null }) {
    const res = await api<{ highlight: Highlight }>(`/me/highlights/${id}`, { method: "PATCH", body: patch });
    if (!res.ok) return setError(res.error);
    setHighlights((list) => list.map((h) => (h.id === id ? res.data.highlight : h)));
  }

  async function deleteHighlight(id: string) {
    setPop(null);
    const res = await api(`/me/highlights/${id}`, { method: "DELETE" });
    if (!res.ok) return setError(res.error);
    setHighlights((list) => list.filter((h) => h.id !== id));
  }

  // ─── Bookmarks ───────────────────────────────────────────────────────
  const here = bookmarks.find((b) => b.chapterId === chapter.id && Math.abs(b.position - topOffset) < 2);
  async function toggleBookmark() {
    if (here) {
      const res = await api(`/me/bookmarks/${here.id}`, { method: "DELETE" });
      if (!res.ok) return setError(res.error);
      setBookmarks((list) => list.filter((b) => b.id !== here.id));
      return;
    }
    const el = root.current;
    const excerpt = (el ? blockAt(el, topOffset)?.textContent : "")?.replace(/\s+/g, " ").trim().slice(0, 140) ?? "";
    const res = await api<{ bookmark: Bookmark }>("/me/bookmarks", { body: { bookId: book.id, chapterId: chapter.id, position: topOffset, excerpt } });
    if (!res.ok) return setError(res.error);
    setBookmarks((list) => [...list, res.data.bookmark]);
  }

  function go(number: number, position?: number) {
    save(true);
    if (listening && number !== chapter.number) {
      setPanel(null);
      void player.goToChapter(number);
      return;
    }
    if (listening && position !== undefined && player.playing) player.playFrom(position);
    if (number === chapter.number && position !== undefined) {
      const el = root.current;
      const target = el ? blockAt(el, position) : null;
      if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - BAR - 16, behavior: "smooth" });
      setPanel(null);
      return;
    }
    router.push(`/read/${book.slug}?ch=${number}${position !== undefined ? `&at=${position}` : ""}`);
  }

  async function markFinished() {
    const res = await api(`/me/books/${book.id}`, { method: "PUT", body: { shelf: "finished" } });
    if (!res.ok) return setError(res.error);
    setFinished(true);
  }

  // ─── Listening ───────────────────────────────────────────────────────
  function startListening() {
    if (listening) {
      if (!player.playing) player.playFrom(topOffset);
      return;
    }
    void player.start({
      book: { id: book.id, slug: book.slug, title: book.title, author: book.author, language: book.language },
      chapters,
      chapter,
      html: html ?? "",
      at: topOffset,
    });
  }

  // ?listen=1 (the Listen button on the book page) starts straight away.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoListen || autoStarted.current || !html) return;
    autoStarted.current = true;
    if (!listening) startListening();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoListen, html]);

  // The player moved on to another chapter: follow it.
  const playerChapter = listening ? player.session!.chapter : null;
  useEffect(() => {
    if (playerChapter && playerChapter.id !== chapter.id) router.replace(`/read/${book.slug}?ch=${playerChapter.number}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerChapter?.id]);

  /** Pressing play after reading on: start where your eyes are, not where the voice stopped. */
  function resumeAt(): number | null {
    const el = root.current;
    const cur = player.session?.sentences[player.index];
    if (!el || !cur || player.session?.chapter.id !== chapter.id) return null;
    const block = blockAt(el, cur.start);
    if (!block) return null;
    const r = block.getBoundingClientRect();
    return r.bottom < BAR || r.top > window.innerHeight - 90 ? topOffset : null;
  }

  // Read-along: highlight the sentence being read, and keep it in view unless you've scrolled away.
  const lastManualScroll = useRef(0);
  useEffect(() => {
    const mark = () => (lastManualScroll.current = Date.now());
    window.addEventListener("wheel", mark, { passive: true });
    window.addEventListener("touchmove", mark, { passive: true });
    window.addEventListener("keydown", mark);
    return () => {
      window.removeEventListener("wheel", mark);
      window.removeEventListener("touchmove", mark);
      window.removeEventListener("keydown", mark);
    };
  }, []);
  const cur = player.current;
  useEffect(() => {
    const el = root.current;
    const highlights = typeof CSS !== "undefined" && "highlights" in CSS ? CSS.highlights : null;
    if (!el || !cur || cur.chapterId !== chapter.id) {
      highlights?.delete("folio-readalong");
      return;
    }
    const range = rangeFor(el, cur.start, cur.end);
    if (!range) return;
    highlights?.set("folio-readalong", new Highlight(range));
    if (Date.now() - lastManualScroll.current > 4000) {
      const r = range.getBoundingClientRect();
      if (r.top < BAR + 20 || r.bottom > window.innerHeight - 140) {
        window.scrollTo({ top: r.top + window.scrollY - window.innerHeight * 0.35, behavior: "smooth" });
      }
    }
  }, [cur?.chapterId, cur?.start, cur?.end, chapter.id, html, chapterHighlights]);
  useEffect(() => () => {
    if (typeof CSS !== "undefined" && "highlights" in CSS) CSS.highlights.delete("folio-readalong");
  }, []);

  // Keyboard: [ and ] move between chapters; Escape closes things.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "Escape") {
        setPop(null);
        setPanel(null);
      }
      if (e.key === "]" && next) go(next.number);
      if (e.key === "[" && prev) go(prev.number);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const activeHighlight = pop && (pop.kind === "highlight" || pop.kind === "note") ? highlights.find((h) => h.id === pop.id) : undefined;
  const iconBtn = `flex size-[36px] items-center justify-center rounded-[7px] transition-colors`;

  return (
    <div
      className="min-h-screen transition-colors duration-300"
      style={
        {
          background: theme.bg,
          color: theme.fg,
          "--reader-fg": theme.fg,
          "--reader-muted": theme.muted,
          "--reader-rule": theme.rule,
          "--reader-hl-alpha": theme.hlAlpha,
        } as React.CSSProperties
      }
    >
      {/* Top bar */}
      <header
        className={`fixed inset-x-0 top-0 z-40 border-b backdrop-blur transition-transform duration-300 ${barsHidden && !panel ? "-translate-y-full" : ""}`}
        style={{ background: theme.bar, borderColor: theme.rule }}
      >
        <div className="mx-auto flex h-[56px] max-w-[1144px] items-center gap-2 px-3 sm:px-6">
          <Link href={`/books/${book.slug}`} className={iconBtn} style={{ color: theme.muted }} aria-label={`Back to ${book.title}`}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M10 3 5 8l5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-[13px] font-medium tracking-[-0.01em]" style={{ color: theme.fg }}>
              {book.title}
            </p>
            <p className="truncate font-mono text-[10.5px]" style={{ color: theme.muted }}>
              {chapter.title}
            </p>
          </div>
          <button type="button" onClick={toggleBookmark} className={iconBtn} style={{ color: here ? theme.fg : theme.muted }} aria-pressed={!!here} aria-label={here ? "Remove bookmark" : "Bookmark this page"}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
              <path d="M4 2.5h8v11L8 10.5l-4 3z" fill={here ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            onClick={startListening}
            className={iconBtn}
            style={{ color: listening ? theme.fg : theme.muted }}
            aria-pressed={listening}
            aria-label={listening ? "Listening" : "Listen to this book"}
          >
            <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden>
              <path d="M3 11V9a6 6 0 0 1 12 0v2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <rect x="2.5" y="10.5" width="3.5" height="5" rx="1.2" fill={listening ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.3" />
              <rect x="12" y="10.5" width="3.5" height="5" rx="1.2" fill={listening ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.3" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => {
              setExplain(null);
              setCompanionTab("ask");
              setPanel(panel === "companion" ? null : "companion");
            }}
            className={iconBtn}
            style={{ color: theme.muted }}
            aria-expanded={panel === "companion"}
            aria-label="Ask the book, people and places"
          >
            <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden>
              <path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5v6a1.5 1.5 0 0 1-1.5 1.5H8l-3.2 2.6c-.3.3-.8 0-.8-.4V12h0a1 1 0 0 1-1-1V4.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              <path d="M6.5 7.5h5M6.5 9.5h3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
          </button>
          <button type="button" onClick={() => setPanel(panel === "settings" ? null : "settings")} className={iconBtn} style={{ color: theme.muted }} aria-expanded={panel === "settings"} aria-label="Reading settings">
            <span className="text-[14px] font-medium">Aa</span>
          </button>
          <button type="button" onClick={() => setPanel(panel === "contents" ? null : "contents")} className={iconBtn} style={{ color: theme.muted }} aria-expanded={panel === "contents"} aria-label="Contents, bookmarks and highlights">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M5.5 4h8M5.5 8h8M5.5 12h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="2.5" cy="4" r=".9" fill="currentColor" />
              <circle cx="2.5" cy="8" r=".9" fill="currentColor" />
              <circle cx="2.5" cy="12" r=".9" fill="currentColor" />
            </svg>
          </button>
        </div>
      </header>

      {panel === "settings" && <SettingsPanel settings={settings} onChange={changeSettings} onClose={() => setPanel(null)} theme={theme} />}
      {panel === "contents" && (
        <ContentsPanel
          chapters={chapters}
          current={chapter}
          bookmarks={bookmarks}
          highlights={highlights}
          theme={theme}
          onGo={go}
          onClose={() => setPanel(null)}
        />
      )}

      {panel === "companion" && (
        <CompanionPanel
          slug={book.slug}
          chapter={{ number: chapter.number, title: chapter.title }}
          theme={theme}
          initialTab={companionTab}
          explain={explain}
          onGo={go}
          onClose={() => setPanel(null)}
        />
      )}

      {/* Text */}
      <main className="px-5 pb-40 pt-[104px] sm:px-8">
        <article
          className="reader-text mx-auto"
          style={{
            maxWidth: `${settings.width}ch`,
            fontFamily: FONT_STACK[settings.font],
            fontSize: `${settings.fontSize}px`,
            lineHeight: settings.lineHeight,
          }}
        >
          {recap && showRecap && <RecapCard recap={recap} theme={theme} onClose={() => setShowRecap(false)} />}
          <p className="mb-10 font-mono text-[11px] uppercase tracking-[0.06em]" style={{ color: theme.muted, fontFamily: "var(--font-mono)" }}>
            Chapter {chapter.number} of {chapters.length} · {duration(chapter.wordCount / WORDS_PER_MINUTE)}
          </p>
          {html === null ? (
            <div className="rounded-[10px] border p-6 text-[14px]" style={{ borderColor: theme.rule, fontFamily: "var(--font-sans)" }}>
              <p style={{ color: theme.fg }}>This chapter didn't load.</p>
              <p className="mt-1" style={{ color: theme.muted }}>
                Check your connection, then{" "}
                <button type="button" className="underline" onClick={() => router.refresh()}>
                  try again
                </button>
                .
              </p>
            </div>
          ) : (
            <div ref={root} onClick={onContentClick} />
          )}
        </article>

        <nav className="mx-auto mt-20 flex max-w-[640px] items-center justify-between gap-4 border-t pt-8" style={{ borderColor: theme.rule }} aria-label="Chapters">
          {prev ? (
            <button type="button" onClick={() => go(prev.number)} className="min-w-0 text-left">
              <span className="block font-mono text-[10.5px]" style={{ color: theme.muted }}>
                Previous
              </span>
              <span className="block truncate text-[14px]">{prev.title}</span>
            </button>
          ) : (
            <span />
          )}
          {next ? (
            <button type="button" onClick={() => go(next.number)} className="min-w-0 text-right">
              <span className="block font-mono text-[10.5px]" style={{ color: theme.muted }}>
                Next
              </span>
              <span className="block truncate text-[14px]">{next.title}</span>
            </button>
          ) : (
            <div className="text-right">
              <p className="font-mono text-[10.5px]" style={{ color: theme.muted }}>
                The end
              </p>
              {finished ? (
                <p className="mt-1 text-[14px]">On your Finished shelf.</p>
              ) : (
                <button type="button" onClick={markFinished} className="mt-2 rounded-[7px] border px-4 py-2 text-[12px] font-semibold" style={{ borderColor: theme.rule }}>
                  Mark as finished
                </button>
              )}
            </div>
          )}
        </nav>
      </main>

      {/* Progress, or the player while listening */}
      {listening ? (
        <footer className="fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur" style={{ background: theme.bar, borderColor: theme.rule }}>
          <PlayerBar theme={theme} onClose={() => player.stop()} resumeAt={resumeAt} />
        </footer>
      ) : (
      <footer
        className={`fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur transition-transform duration-300 ${barsHidden && !panel ? "translate-y-full" : ""}`}
        style={{ background: theme.bar, borderColor: theme.rule }}
      >
        <div className="h-[2px] w-full" style={{ background: theme.rule }}>
          <div className="h-full transition-[width] duration-300" style={{ width: `${percent}%`, background: theme.fg }} />
        </div>
        <div className="mx-auto flex h-[38px] max-w-[1144px] items-center justify-between gap-3 px-5 font-mono text-[10.5px] sm:px-8" style={{ color: theme.muted }}>
          <span>{Math.floor(percent)}%</span>
          <span className="truncate">
            {chapterLeft > 30 ? `${duration(chapterLeft / WORDS_PER_MINUTE)} left in chapter · ` : ""}
            {duration(bookLeft / WORDS_PER_MINUTE)} left in book
          </span>
        </div>
      </footer>
      )}

      {/* Selection toolbar */}
      {pop?.kind === "selection" && (
        <Floating x={pop.x} y={pop.y} theme={theme}>
          {COLORS.map((c) => (
            <button key={c} type="button" onClick={() => addHighlight(c)} className="flex size-[30px] items-center justify-center" aria-label={`Highlight ${c}`}>
              <span className="size-[14px] rounded-full" style={{ background: HIGHLIGHT_SWATCH[c] }} />
            </button>
          ))}
          <Divider theme={theme} />
          <ToolButton onClick={() => addHighlight("yellow", true)}>Note</ToolButton>
          {pop.word && <ToolButton onClick={() => setPop({ kind: "define", word: pop.word! })}>Define</ToolButton>}
          {!pop.word && (
            <ToolButton
              onClick={() => {
                setExplain({ chapter: chapter.number, start: pop.start, end: pop.end, text: pop.quote.trim().slice(0, 2000) });
                setCompanionTab("ask");
                setPanel("companion");
                window.getSelection()?.removeAllRanges();
                setPop(null);
              }}
            >
              Explain
            </ToolButton>
          )}
          <ToolButton
            onClick={() => {
              navigator.clipboard?.writeText(`“${pop.quote.trim()}” — ${book.title}, ${book.author}`);
              window.getSelection()?.removeAllRanges();
              setPop(null);
            }}
          >
            Copy
          </ToolButton>
        </Floating>
      )}

      {pop?.kind === "highlight" && activeHighlight && (
        <Floating x={pop.x} y={pop.y} theme={theme}>
          {COLORS.map((c) => (
            <button key={c} type="button" onClick={() => updateHighlight(activeHighlight.id, { color: c })} className="flex size-[30px] items-center justify-center" aria-label={`Make it ${c}`}>
              <span className="size-[14px] rounded-full" style={{ background: HIGHLIGHT_SWATCH[c], outline: c === activeHighlight.color ? `2px solid ${theme.fg}` : "none", outlineOffset: 2 }} />
            </button>
          ))}
          <Divider theme={theme} />
          <ToolButton onClick={() => setPop({ kind: "note", id: activeHighlight.id })}>{activeHighlight.note ? "Edit note" : "Note"}</ToolButton>
          <ToolButton onClick={() => deleteHighlight(activeHighlight.id)}>Delete</ToolButton>
        </Floating>
      )}

      {pop?.kind === "note" && activeHighlight && (
        <NoteDialog
          highlight={activeHighlight}
          theme={theme}
          onSave={async (note) => {
            await updateHighlight(activeHighlight.id, { note: note.trim() || null });
            setPop(null);
          }}
          onClose={() => setPop(null)}
        />
      )}

      {pop?.kind === "define" && <Dictionary word={pop.word} theme={theme} onClose={() => setPop(null)} />}

      {error && (
        <div role="alert" className="fixed bottom-[56px] left-1/2 z-50 w-[min(92vw,420px)] -translate-x-1/2 rounded-[9px] border border-[#5a2f2f] bg-[#1d1414] px-4 py-3 text-[12.5px] text-[#e5b3b3] shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss" className="text-[#8a6a6a] hover:text-white">
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export type Theme = (typeof THEMES)[keyof typeof THEMES];

function Floating({ x, y, theme, children }: { x: number; y: number; theme: Theme; children: React.ReactNode }) {
  const left = typeof window === "undefined" ? x : Math.min(Math.max(x, 170), window.innerWidth - 170);
  const above = y > 120;
  return (
    <div
      role="toolbar"
      className="fixed z-50 flex -translate-x-1/2 items-center gap-0.5 rounded-[10px] border p-1 shadow-[0_16px_40px_-8px_rgba(0,0,0,0.6)]"
      style={{ left, top: above ? y - 52 : y + 34, background: theme.panel, borderColor: theme.rule, color: theme.fg, fontFamily: "var(--font-sans)" }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {children}
    </div>
  );
}

function ToolButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="h-[30px] rounded-[6px] px-2.5 text-[12px] font-medium hover:bg-black/10">
      {children}
    </button>
  );
}

function Divider({ theme }: { theme: Theme }) {
  return <span className="mx-1 h-[18px] w-px" style={{ background: theme.rule }} />;
}

function NoteDialog({ highlight, theme, onSave, onClose }: { highlight: Highlight; theme: Theme; onSave: (note: string) => Promise<void>; onClose: () => void }) {
  const [note, setNote] = useState(highlight.note ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Note"
        className="w-full max-w-[460px] rounded-[12px] border p-5 shadow-2xl"
        style={{ background: theme.panel, borderColor: theme.rule, color: theme.fg, fontFamily: "var(--font-sans)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <blockquote className="line-clamp-3 border-l-2 pl-3 text-[13.5px] leading-5" style={{ borderColor: HIGHLIGHT_SWATCH[highlight.color], color: theme.muted }}>
          {highlight.quote}
        </blockquote>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          autoFocus
          rows={4}
          maxLength={5000}
          placeholder="Your note"
          aria-label="Your note"
          className="mt-4 w-full resize-y rounded-[7px] border bg-transparent p-3 text-[14px] leading-5 outline-none"
          style={{ borderColor: theme.rule }}
        />
        <div className="mt-4 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="h-[36px] px-3 text-[12px] font-semibold" style={{ color: theme.muted }}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onSave(note);
              setBusy(false);
            }}
            className="h-[36px] rounded-[7px] px-4 text-[12px] font-semibold"
            style={{ background: theme.fg, color: theme.bg }}
          >
            {busy ? "Saving…" : "Save note"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ContentsPanel({
  chapters,
  current,
  bookmarks,
  highlights,
  theme,
  onGo,
  onClose,
}: {
  chapters: ChapterInfo[];
  current: ChapterInfo;
  bookmarks: Bookmark[];
  highlights: Highlight[];
  theme: Theme;
  onGo: (chapter: number, position?: number) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"contents" | "bookmarks" | "highlights">("contents");
  const numberOf = (id: string) => chapters.find((c) => c.id === id)?.number ?? 1;
  const titleOf = (id: string) => chapters.find((c) => c.id === id)?.title ?? "";
  const currentRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: "center" });
  }, []);
  const sortByPlace = <T extends { chapterId: string }>(list: T[], pos: (x: T) => number) =>
    [...list].sort((a, b) => numberOf(a.chapterId) - numberOf(b.chapterId) || pos(a) - pos(b));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-[380px] flex-col border-l shadow-2xl"
        style={{ background: theme.panel, borderColor: theme.rule, color: theme.fg, fontFamily: "var(--font-sans)" }}
        onClick={(e) => e.stopPropagation()}
        aria-label="Contents"
      >
        <div className="flex items-center justify-between border-b px-5 pt-4" style={{ borderColor: theme.rule }}>
          <nav className="flex gap-1">
            {(["contents", "bookmarks", "highlights"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                aria-pressed={tab === t}
                className="-mb-px border-b px-2 pb-3 text-[12.5px] capitalize"
                style={{ borderColor: tab === t ? theme.fg : "transparent", color: tab === t ? theme.fg : theme.muted }}
              >
                {t}
              </button>
            ))}
          </nav>
          <button type="button" onClick={onClose} className="pb-3 text-[18px] leading-none" style={{ color: theme.muted }} aria-label="Close">
            ×
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-3">
          {tab === "contents" && (
            <ol>
              {chapters.map((c) => (
                <li key={c.id} ref={c.id === current.id ? currentRef : undefined}>
                  <button
                    type="button"
                    onClick={() => onGo(c.number)}
                    className="flex w-full items-baseline justify-between gap-3 rounded-[7px] px-3 py-2.5 text-left hover:bg-black/10"
                    aria-current={c.id === current.id ? "true" : undefined}
                  >
                    <span className="flex min-w-0 items-baseline gap-3">
                      <span className="w-6 shrink-0 font-mono text-[10.5px]" style={{ color: theme.muted }}>
                        {c.number}
                      </span>
                      <span className={`truncate text-[13.5px] ${c.id === current.id ? "font-semibold" : ""}`}>{c.title}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px]" style={{ color: theme.muted }}>
                      {duration(c.wordCount / WORDS_PER_MINUTE)}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {tab === "bookmarks" &&
            (bookmarks.length === 0 ? (
              <p className="px-3 py-6 text-[13px]" style={{ color: theme.muted }}>
                No bookmarks in this book. Tap the bookmark at the top to add one.
              </p>
            ) : (
              <ul>
                {sortByPlace(bookmarks, (b) => b.position).map((b) => (
                  <li key={b.id}>
                    <button type="button" onClick={() => onGo(numberOf(b.chapterId), b.position)} className="w-full rounded-[7px] px-3 py-2.5 text-left hover:bg-black/10">
                      <span className="line-clamp-2 text-[13px] leading-5">{b.excerpt || titleOf(b.chapterId)}</span>
                      <span className="mt-0.5 block font-mono text-[10px]" style={{ color: theme.muted }}>
                        {titleOf(b.chapterId)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
          {tab === "highlights" &&
            (highlights.length === 0 ? (
              <p className="px-3 py-6 text-[13px]" style={{ color: theme.muted }}>
                No highlights yet. Select some words to add one.
              </p>
            ) : (
              <ul>
                {sortByPlace(highlights, (h) => h.start).map((h) => (
                  <li key={h.id}>
                    <button type="button" onClick={() => onGo(numberOf(h.chapterId), h.start)} className="flex w-full gap-3 rounded-[7px] px-3 py-2.5 text-left hover:bg-black/10">
                      <span className="mt-1 w-[3px] shrink-0 self-stretch rounded-full" style={{ background: HIGHLIGHT_SWATCH[h.color] }} />
                      <span className="min-w-0">
                        <span className="line-clamp-3 text-[13px] leading-5">{h.quote}</span>
                        {h.note && (
                          <span className="mt-1 line-clamp-2 block text-[12px]" style={{ color: theme.muted }}>
                            {h.note}
                          </span>
                        )}
                        <span className="mt-0.5 block font-mono text-[10px]" style={{ color: theme.muted }}>
                          {titleOf(h.chapterId)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      </aside>
    </div>
  );
}
