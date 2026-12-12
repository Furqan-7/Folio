"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AskSource, CompanionEntry } from "@folio/shared";
import { api } from "../../lib/client";
import type { Theme } from "./Reader";

interface Message {
  id: string;
  kind: "ask" | "explain";
  question: string;
  answer: string;
  sources: AskSource[];
  upToChapter: number;
  createdAt: string;
}
interface Allowance {
  limit: number | null;
  used: number;
  left: number | null;
}

export type CompanionTab = "ask" | "people";
export interface ExplainRequest {
  chapter: number;
  start: number;
  end: number;
  text: string;
}

/**
 * The reading companion: questions to the book, passage explanations and the list of people and
 * places. Everything is limited to the chapter the reader is in, so nothing ahead is spoiled.
 */
export function CompanionPanel({
  slug,
  chapter,
  theme,
  initialTab,
  explain,
  onGo,
  onClose,
}: {
  slug: string;
  chapter: { number: number; title: string };
  theme: Theme;
  initialTab: CompanionTab;
  explain: ExplainRequest | null;
  onGo: (chapter: number, position?: number) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<CompanionTab>(initialTab);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-[420px] flex-col border-l shadow-2xl"
        style={{ background: theme.panel, borderColor: theme.rule, color: theme.fg, fontFamily: "var(--font-sans)" }}
        onClick={(e) => e.stopPropagation()}
        aria-label="Reading companion"
      >
        <div className="flex items-center justify-between border-b px-5 pt-4" style={{ borderColor: theme.rule }}>
          <nav className="flex gap-1">
            {(
              [
                ["ask", "Ask the book"],
                ["people", "People and places"],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                aria-pressed={tab === t}
                className="-mb-px border-b px-2 pb-3 text-[12.5px]"
                style={{ borderColor: tab === t ? theme.fg : "transparent", color: tab === t ? theme.fg : theme.muted }}
              >
                {label}
              </button>
            ))}
          </nav>
          <button type="button" onClick={onClose} className="pb-3 text-[18px] leading-none" style={{ color: theme.muted }} aria-label="Close">
            ×
          </button>
        </div>
        {tab === "ask" ? <Ask slug={slug} chapter={chapter} theme={theme} explain={explain} onGo={onGo} /> : <People slug={slug} chapter={chapter} theme={theme} />}
      </aside>
    </div>
  );
}

function Ask({ slug, chapter, theme, explain, onGo }: { slug: string; chapter: { number: number; title: string }; theme: Theme; explain: ExplainRequest | null; onGo: (chapter: number, position?: number) => void }) {
  const [state, setState] = useState<{ configured: boolean; ready: boolean; allowance: Allowance; messages: Message[] } | null>(null);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const explained = useRef<ExplainRequest | null>(null);

  useEffect(() => {
    let live = true;
    api<NonNullable<typeof state>>(`/books/${slug}/ask`, { method: "GET" }).then((r) => {
      if (!live) return;
      if (r.ok) setState(r.data);
      else setError(r.error);
    });
    return () => {
      live = false;
    };
  }, [slug]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [state?.messages.length, busy]);

  async function send(path: string, body: unknown, pending: string) {
    setBusy(pending);
    setError(null);
    const r = await api<{ message: Message; allowance: Allowance }>(path, { method: "POST", body });
    setBusy(null);
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    setState((s) => (s ? { ...s, allowance: r.data.allowance, messages: [...s.messages, r.data.message] } : s));
    return true;
  }

  // An "Explain" from the selection toolbar runs as soon as the panel is ready.
  useEffect(() => {
    if (!state || !explain || explained.current === explain) return;
    explained.current = explain;
    void send(`/books/${slug}/explain`, explain, explain.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, explain, slug]);

  async function ask(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (q.length < 2 || busy) return;
    if (await send(`/books/${slug}/ask`, { question: q, upToChapter: chapter.number }, q)) setQuestion("");
  }

  async function clear() {
    if (!confirm("Clear this conversation?")) return;
    await api(`/books/${slug}/ask`, { method: "DELETE" });
    setState((s) => (s ? { ...s, messages: [] } : s));
  }

  const muted = { color: theme.muted };
  const canAsk = !!state?.configured && state.ready && state.allowance.left !== 0;

  return (
    <>
      <div className="flex-1 overflow-y-auto px-5 py-4">
        <p className="text-[12px] leading-5" style={muted}>
          Answers use only chapters 1 to {chapter.number}, so nothing ahead is given away. They are written by AI from the book&apos;s text and can be wrong.
        </p>
        {state && !state.configured && <Note theme={theme}>Ask the book isn&apos;t switched on yet.</Note>}
        {state?.configured && !state.ready && <Note theme={theme}>This book isn&apos;t ready for questions yet. Explaining passages still works.</Note>}
        <div className="mt-5 space-y-6">
          {state?.messages.map((m) => (
            <div key={m.id}>
              <p className="text-[13.5px] font-medium leading-5">
                {m.kind === "explain" ? (
                  <>
                    <span className="font-mono text-[10.5px] font-normal" style={muted}>
                      Explain ·{" "}
                    </span>
                    <span className="italic">“{m.question.length > 160 ? `${m.question.slice(0, 160)}…` : m.question}”</span>
                  </>
                ) : (
                  m.question
                )}
              </p>
              <p className="mt-2 whitespace-pre-line text-[13.5px] leading-[22px]" style={{ opacity: 0.92 }}>
                {m.answer}
              </p>
              {m.sources.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {m.sources.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => onGo(s.chapter, s.start)}
                      title={s.excerpt}
                      className="rounded-full border px-2 py-[2px] font-mono text-[10.5px] hover:opacity-80"
                      style={{ borderColor: theme.rule, color: theme.muted }}
                    >
                      Ch. {s.chapter}: {s.chapterTitle.length > 24 ? `${s.chapterTitle.slice(0, 24)}…` : s.chapterTitle}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {busy && (
            <div>
              <p className="text-[13.5px] font-medium leading-5">{busy.length > 160 ? `${busy.slice(0, 160)}…` : busy}</p>
              <p className="mt-2 text-[13px]" style={muted}>
                Reading…
              </p>
            </div>
          )}
          <div ref={end} />
        </div>
      </div>
      <form onSubmit={ask} className="border-t px-4 py-3" style={{ borderColor: theme.rule }}>
        {error && (
          <p role="alert" className="mb-2 text-[12px] leading-5 text-[#d58a8a]">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void ask(e);
              }
            }}
            rows={2}
            maxLength={1000}
            disabled={!canAsk}
            placeholder={canAsk ? "Who is…? Why did…? What does … mean?" : ""}
            aria-label="Your question"
            className="min-h-[44px] flex-1 resize-none rounded-[8px] border bg-transparent px-3 py-2 text-[13.5px] outline-none placeholder:opacity-50 disabled:opacity-50"
            style={{ borderColor: theme.rule, color: theme.fg }}
          />
          <button
            type="submit"
            disabled={!canAsk || !!busy || question.trim().length < 2}
            className="h-[44px] rounded-[8px] px-4 text-[12.5px] font-semibold disabled:opacity-40"
            style={{ background: theme.fg, color: theme.panel }}
          >
            Ask
          </button>
        </div>
        <div className="mt-2 flex justify-between font-mono text-[10.5px]" style={muted}>
          <span>
            {state?.allowance.limit != null
              ? state.allowance.left === 0
                ? "No questions left today. More at midnight, or go Premium."
                : `${state.allowance.left} of ${state.allowance.limit} left today`
              : state
                ? "No daily limit"
                : ""}
          </span>
          {!!state?.messages.length && (
            <button type="button" onClick={clear} className="hover:underline">
              Clear
            </button>
          )}
        </div>
      </form>
    </>
  );
}

function People({ slug, chapter, theme }: { slug: string; chapter: { number: number }; theme: Theme }) {
  const [data, setData] = useState<{ available: boolean; entries: CompanionEntry[]; hidden: number } | { error: string } | null>(null);
  const [kind, setKind] = useState<"character" | "place">("character");
  const [q, setQ] = useState("");
  useEffect(() => {
    let live = true;
    api<{ available: boolean; entries: CompanionEntry[]; hidden: number }>(`/books/${slug}/companion?upTo=${chapter.number}`, { method: "GET" }).then((r) => {
      if (live) setData(r.ok ? r.data : { error: r.error });
    });
    return () => {
      live = false;
    };
  }, [slug, chapter.number]);

  const muted = { color: theme.muted };
  if (!data) return <p className="px-5 py-4 text-[13px]" style={muted}>Loading…</p>;
  if ("error" in data) return <p className="px-5 py-4 text-[13px]" style={muted}>{data.error}</p>;
  if (!data.available) return <p className="px-5 py-4 text-[13px] leading-5" style={muted}>There&apos;s no list of people and places for this book yet.</p>;
  const shown = data.entries.filter((e) => e.kind === kind && (!q || e.name.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="flex-1 overflow-y-auto px-5 py-4">
      <div className="flex items-center gap-2">
        {(["character", "place"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            aria-pressed={kind === k}
            className="rounded-full border px-3 py-1 text-[12px]"
            style={{ borderColor: kind === k ? theme.fg : theme.rule, color: kind === k ? theme.fg : theme.muted }}
          >
            {k === "character" ? "People" : "Places"}
          </button>
        ))}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find"
          aria-label="Find a name"
          className="ml-auto h-[30px] w-[120px] rounded-full border bg-transparent px-3 text-[12px] outline-none"
          style={{ borderColor: theme.rule, color: theme.fg }}
        />
      </div>
      <ul className="mt-4 space-y-4">
        {shown.map((e) => (
          <li key={`${e.kind}-${e.name}`}>
            <p className="flex items-baseline justify-between gap-3 text-[13.5px] font-medium">
              {e.name}
              <span className="shrink-0 font-mono text-[10px] font-normal" style={muted}>
                from ch. {e.chapter}
              </span>
            </p>
            <p className="mt-1 text-[13px] leading-5" style={{ opacity: 0.85 }}>
              {e.description}
            </p>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="text-[13px]" style={muted}>
            {q ? "No one by that name yet." : kind === "character" ? "No one listed up to this chapter." : "No places listed up to this chapter."}
          </li>
        )}
      </ul>
      {data.hidden > 0 && (
        <p className="mt-6 text-[12px]" style={muted}>
          {data.hidden} more {data.hidden === 1 ? "entry appears" : "entries appear"} later in the book.
        </p>
      )}
    </div>
  );
}

function Note({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  return (
    <p className="mt-4 rounded-[8px] border px-3 py-2.5 text-[12.5px] leading-5" style={{ borderColor: theme.rule, color: theme.muted }}>
      {children}
    </p>
  );
}

export interface Recap {
  show: true;
  days: number;
  lastChapter: number;
  chapters: { number: number; title: string; summary: string }[];
}

/** "Previously in this book": shown once at the top of the page when a reader comes back after a break. */
export function RecapCard({ recap, theme, onClose }: { recap: Recap; theme: Theme; onClose: () => void }) {
  return (
    <section className="mb-10 rounded-[10px] border px-5 py-4" style={{ borderColor: theme.rule, fontFamily: "var(--font-sans)" }} aria-label="Previously in this book">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[14px] font-medium">Previously in this book</p>
          <p className="mt-0.5 font-mono text-[10.5px]" style={{ color: theme.muted }}>
            {recap.days} days since you last read · AI summaries, reviewed by Folio
          </p>
        </div>
        <button type="button" onClick={onClose} className="text-[18px] leading-none" style={{ color: theme.muted }} aria-label="Hide recap">
          ×
        </button>
      </div>
      <div className="mt-3 space-y-3">
        {recap.chapters.map((c) => (
          <div key={c.number}>
            <p className="font-mono text-[10.5px]" style={{ color: theme.muted }}>
              Chapter {c.number} · {c.title}
            </p>
            <p className="mt-1 text-[13.5px] leading-[22px]">{c.summary}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
