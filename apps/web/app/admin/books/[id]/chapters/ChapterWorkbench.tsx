"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { btn } from "../../../../components/site/ui";
import { inputClass } from "../../../../components/forms/Fields";
import { api } from "../../../../lib/client";

export interface PreviewChapter {
  id: string;
  number: number;
  title: string;
  wordCount: number;
}

interface Loaded {
  chapter: PreviewChapter;
  blocks: string[];
  splittable: boolean;
}

/** Under this a chapter is often a stray heading or a contents page; over the other, a missed heading. */
const SHORT = 150;
const LONG = 20000;

const HEADING = /^<h[1-6][\s>]/i;
const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/**
 * The preview step: one chapter's text, as readers will get it, with the tools to fix a conversion.
 * Each change is saved at once; nothing reaches readers until the book is published.
 */
export function ChapterWorkbench({ bookId, chapters, locked, hasPdf }: { bookId: string; chapters: PreviewChapter[]; locked: boolean; hasPdf: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState(chapters[0]!.id);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPdf, setShowPdf] = useState(false);
  const [title, setTitle] = useState("");
  const [splitAt, setSplitAt] = useState<number | null>(null);
  const [splitTitle, setSplitTitle] = useState("");
  const [version, setVersion] = useState(0);

  const current = chapters.find((c) => c.id === selected) ?? chapters[0]!;

  // If the selected chapter went away (merged or removed), fall back to the first one.
  useEffect(() => {
    if (!chapters.some((c) => c.id === selected)) setSelected(chapters[0]!.id);
  }, [chapters, selected]);

  const load = useCallback(
    async (id: string) => {
      setLoadError(null);
      const res = await api<Loaded>(`/admin/books/${bookId}/chapters/${id}`, { method: "GET" });
      if (!res.ok) return setLoadError(res.error);
      setLoaded(res.data);
      setTitle(res.data.chapter.title);
    },
    [bookId],
  );

  useEffect(() => {
    setSplitAt(null);
    setError(null);
    void load(current.id);
  }, [current.id, version, load]);

  /** Saves one change, then shows `next` (or the same chapter) with fresh text. */
  async function run(path: string, init: { method?: string; body?: unknown }, next?: string) {
    setBusy(true);
    setError(null);
    const res = await api<{ chapterId?: string }>(path, init);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setSplitAt(null);
    if (next) setSelected(next);
    setVersion((v) => v + 1);
    router.refresh();
  }

  const base = `/admin/books/${bookId}/chapters/${current.id}`;
  const index = chapters.findIndex((c) => c.id === current.id);
  const shown = loaded?.chapter.id === current.id ? loaded : null;

  return (
    <div className={`grid gap-5 ${showPdf ? "xl:grid-cols-[240px_1fr_1fr]" : "lg:grid-cols-[260px_1fr]"}`}>
      <nav aria-label="Chapters" className="max-h-[78vh] overflow-y-auto rounded-[10px] border border-[#232323] bg-[#131313] p-1.5 lg:sticky lg:top-6 lg:self-start">
        <ol>
          {chapters.map((c) => {
            const flag = c.wordCount < SHORT ? "short" : c.wordCount > LONG ? "long" : null;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setSelected(c.id)}
                  aria-current={c.id === current.id ? "true" : undefined}
                  className={`flex w-full items-baseline gap-2 rounded-[6px] px-2.5 py-2 text-left transition-colors ${c.id === current.id ? "bg-[#222] text-white" : "text-[#bdbdbd] hover:bg-[#1a1a1a]"}`}
                >
                  <span className="w-6 shrink-0 font-mono text-[10.5px] text-[#666]">{c.number}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px]">{c.title}</span>
                  <span className={`shrink-0 font-mono text-[10.5px] ${flag ? "text-[#c9b37a]" : "text-[#666]"}`} title={flag === "short" ? "Very short: a stray heading or contents page?" : flag === "long" ? "Very long: a missed chapter heading?" : undefined}>
                    {flag ?? c.wordCount.toLocaleString("en-IN")}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section className="min-w-0 rounded-[10px] border border-[#232323] bg-[#141414]">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#1f1f1f] p-3">
          <form
            className="flex min-w-[240px] flex-1 items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim() && title.trim() !== current.title) void run(base, { method: "PATCH", body: { title: title.trim() } });
            }}
          >
            <label className="sr-only" htmlFor="chapter-title">
              Chapter title
            </label>
            <input id="chapter-title" className={`${inputClass} h-[34px] text-[13.5px]`} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} disabled={busy} />
            <button type="submit" className={`${btn.secondary} h-[34px]`} disabled={busy || !title.trim() || title.trim() === current.title}>
              Rename
            </button>
          </form>
          {!locked && (
            <>
              <button
                type="button"
                className={`${btn.secondary} h-[34px]`}
                disabled={busy || index === 0}
                title={index === 0 ? "The first chapter has nothing before it." : undefined}
                onClick={() => {
                  if (confirm(`Join “${current.title}” onto the end of “${chapters[index - 1]?.title}”?`)) void run(`${base}/merge`, {}, chapters[index - 1]!.id);
                }}
              >
                Join with previous
              </button>
              <button
                type="button"
                className={`${btn.secondary} h-[34px] text-[#e3a9a9]`}
                disabled={busy || chapters.length < 2}
                onClick={() => {
                  if (confirm(`Remove “${current.title}” and its ${current.wordCount.toLocaleString("en-IN")} words from the book? Use this for contents pages, notices and other text that isn't the book.`))
                    void run(base, { method: "DELETE" }, (chapters[index - 1] ?? chapters[index + 1])!.id);
                }}
              >
                Remove
              </button>
            </>
          )}
          {hasPdf && (
            <button type="button" className={`${btn.text} ml-auto px-2 text-[12px]`} onClick={() => setShowPdf((s) => !s)} aria-pressed={showPdf}>
              {showPdf ? "Hide the PDF" : "Compare with the PDF"}
            </button>
          )}
        </div>
        {error && <p className="border-b border-[#1f1f1f] bg-[#1a1313] px-4 py-2.5 text-[12.5px] leading-5 text-[#e3a9a9]">{error}</p>}

        <div className="px-5 py-6 sm:px-8">
          {loadError ? (
            <p className="text-[13px] text-[#e3a9a9]">{loadError}</p>
          ) : !shown ? (
            <p className="text-[13px] text-[#666]">Loading…</p>
          ) : (
            <article className="mx-auto max-w-[640px] font-serif text-[16px] leading-[1.7] text-[#d9d9d9] [&_blockquote]:border-l [&_blockquote]:border-[#333] [&_blockquote]:pl-4 [&_h1]:mb-4 [&_h1]:text-[22px] [&_h1]:text-white [&_h2]:mb-4 [&_h2]:text-[20px] [&_h2]:font-medium [&_h2]:text-white [&_h3]:mb-3 [&_h3]:text-[17px] [&_h3]:text-white [&_p]:mb-4">
              {shown.blocks.map((block, i) => (
                <div key={i}>
                  {i > 0 && !locked && shown.splittable && (
                    <SplitPoint
                      open={splitAt === i}
                      busy={busy}
                      title={splitTitle}
                      onOpen={() => {
                        setSplitAt(i);
                        setSplitTitle(HEADING.test(block) ? plain(block).slice(0, 200) : `Chapter ${current.number + 1}`);
                      }}
                      onTitle={setSplitTitle}
                      onCancel={() => setSplitAt(null)}
                      onConfirm={() => splitTitle.trim() && void run(`${base}/split`, { body: { at: i, title: splitTitle.trim() } })}
                    />
                  )}
                  <div dangerouslySetInnerHTML={{ __html: block }} />
                </div>
              ))}
              {!locked && !shown.splittable && shown.blocks.length > 0 && (
                <p className="mt-6 font-sans text-[12px] text-[#666]">This chapter&apos;s text isn&apos;t in separate paragraphs, so it can&apos;t be split here.</p>
              )}
            </article>
          )}
        </div>
      </section>

      {showPdf && (
        <section className="min-h-[70vh] overflow-hidden rounded-[10px] border border-[#232323] bg-[#141414] xl:sticky xl:top-6 xl:h-[86vh]">
          <iframe title="The original PDF" src={`/api/admin/books/${bookId}/original`} className="h-[78vh] w-full xl:h-full" />
        </section>
      )}
    </div>
  );
}

function SplitPoint({
  open,
  busy,
  title,
  onOpen,
  onTitle,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  busy: boolean;
  title: string;
  onOpen: () => void;
  onTitle: (t: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) {
    return (
      <div className="group relative -my-2 flex h-4 items-center font-sans">
        <span className="h-px flex-1 bg-transparent group-hover:bg-[#333] group-focus-within:bg-[#333]" />
        <button type="button" onClick={onOpen} className="px-2 font-mono text-[10.5px] text-transparent hover:text-white focus:text-white group-hover:text-[#8a8a8a]">
          start a new chapter here
        </button>
        <span className="h-px flex-1 bg-transparent group-hover:bg-[#333] group-focus-within:bg-[#333]" />
      </div>
    );
  }
  return (
    <form
      className="my-4 flex flex-wrap items-center gap-2 rounded-[8px] border border-[#3a3a3a] bg-[#1a1a1a] p-2.5 font-sans"
      onSubmit={(e) => {
        e.preventDefault();
        onConfirm();
      }}
    >
      <label className="sr-only" htmlFor="split-title">
        New chapter title
      </label>
      <input id="split-title" autoFocus className={`${inputClass} h-[32px] min-w-[200px] flex-1 text-[13px]`} value={title} maxLength={200} onChange={(e) => onTitle(e.target.value)} placeholder="New chapter title" />
      <button type="submit" className={`${btn.primary} h-[32px]`} disabled={busy || !title.trim()}>
        {busy ? "Splitting…" : "Start new chapter"}
      </button>
      <button type="button" className={`${btn.text} px-1 text-[12px]`} onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}
