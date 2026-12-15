"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { duration, type BookCard } from "../../lib/library";
import { SectionHeading, btn } from "../site/ui";
import { CLOTHS, hash } from "./spines";

/**
 * Design 2, "Thick and thin": every book on one dark shelf, shortest to longest, each spine as thick
 * as the book is long. Pick a spine and it slides out under a spotlight with its cover.
 */
export function LengthShelf({ books }: { books: BookCard[] }) {
  const sorted = useMemo(() => [...books].sort((a, b) => a.readingMinutes - b.readingMinutes), [books]);
  const min = sorted[0]?.readingMinutes ?? 0;
  const max = sorted.at(-1)?.readingMinutes ?? 1;
  const [active, setActive] = useState(Math.floor(sorted.length / 3));
  const row = useRef<HTMLDivElement>(null);
  const spines = useRef<(HTMLButtonElement | null)[]>([]);
  const [light, setLight] = useState<number | null>(null);

  // Keep the spotlight over the chosen spine, and that spine in view when the row scrolls.
  useLayoutEffect(() => {
    const place = () => {
      const el = spines.current[active];
      const box = row.current;
      if (!el || !box) return;
      setLight(el.offsetLeft + el.offsetWidth / 2 - box.scrollLeft);
    };
    const el = spines.current[active];
    const box = row.current;
    if (el && box && (el.offsetLeft < box.scrollLeft || el.offsetLeft + el.offsetWidth > box.scrollLeft + box.clientWidth)) {
      box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2, behavior: "smooth" });
    }
    place();
    const box2 = row.current;
    box2?.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      box2?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [active]);

  if (sorted.length < 6) return null;
  const current = sorted[active]!;
  const width = (m: number) => 16 + 50 * Math.sqrt((m - min) / Math.max(1, max - min));
  const share = (current.readingMinutes - min) / Math.max(1, max - min);

  return (
    <section aria-label="Thick and thin" className="relative overflow-hidden rounded-[14px] border border-[#1d1d1d] bg-[#0f0f0f] [--pad:24px] sm:[--pad:40px]">
      <div className="relative z-10 flex flex-col gap-3 px-6 pt-8 sm:flex-row sm:items-end sm:justify-between sm:px-10 sm:pt-11">
        <div>
          <p className="mb-5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#666]">Shelf 02 · shortest to longest</p>
          <SectionHeading title="Thick and thin." sub="Every spine is as wide as its book is long." />
        </div>
        <p className="max-w-[330px] text-[14.5px] leading-5 tracking-[-0.01em] text-[#bcbcbc]">
          Take a quick evening read from the left, or a long winter one from the right.
        </p>
      </div>

      {/* The spotlight, following the chosen spine. */}
      {light !== null && (
        <div
          aria-hidden
          className="pointer-events-none absolute top-0 h-[520px] w-[360px] -translate-x-1/2 transition-[left] duration-500 ease-out sm:h-[600px]"
          style={{
            left: `calc(${light}px + var(--pad))`,
            background: "radial-gradient(50% 75% at 50% 0%, rgba(255,255,255,0.11), rgba(255,255,255,0.03) 55%, rgba(255,255,255,0) 75%)",
          }}
        />
      )}

      <div className="relative">
        <div
          ref={row}
          role="listbox"
          aria-label="Books, shortest to longest"
          aria-activedescendant={`len-${current.id}`}
          className="mt-10 overflow-x-auto px-[var(--pad)] pb-2 pt-8 [scrollbar-width:none] sm:mt-12 [--s:0.78] sm:[--s:1]"
        >
          <div className="flex w-max items-end gap-[2px]">
            {sorted.map((b, i) => {
              const h = hash(b.slug);
              const cloth = CLOTHS[h % CLOTHS.length]!;
              const on = i === active;
              const hours = b.readingMinutes / 60;
              const prevHours = i > 0 ? sorted[i - 1]!.readingMinutes / 60 : -1;
              const labelled = i === 0 || i === sorted.length - 1 || Math.floor(hours / 4) > Math.floor(prevHours / 4);
              return (
                <div key={b.id} className="flex flex-col items-center">
                  <button
                    id={`len-${b.id}`}
                    ref={(el) => {
                      spines.current[i] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={on}
                    aria-label={`${b.title}, ${duration(b.readingMinutes)}`}
                    onClick={() => setActive(i)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowRight" && i < sorted.length - 1) (e.preventDefault(), setActive(i + 1), spines.current[i + 1]?.focus());
                      if (e.key === "ArrowLeft" && i > 0) (e.preventDefault(), setActive(i - 1), spines.current[i - 1]?.focus());
                    }}
                    className={`relative flex flex-col items-center overflow-hidden rounded-t-[3px] rounded-b-[1px] border border-black/60 py-2 transition-[transform,filter] duration-300 ease-out ${
                      on ? "-translate-y-6" : "hover:-translate-y-2"
                    } ${light !== null && !on ? "brightness-[0.72]" : ""}`}
                    style={{
                      width: `calc(${width(b.readingMinutes).toFixed(1)}px * var(--s))`,
                      height: `calc(${250 + ((h >> 5) % 6) * 10}px * var(--s))`,
                      background: cloth.bg,
                      color: cloth.ink,
                    }}
                  >
                    <span aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.3),rgba(255,255,255,0.1)_20%,rgba(255,255,255,0)_55%,rgba(0,0,0,0.28))]" />
                    <span aria-hidden className="relative h-[3px] w-full" style={{ background: cloth.rule }} />
                    <span className="relative mt-2 min-h-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[length:calc(12.5px*var(--s))] font-medium leading-none tracking-[-0.01em] [writing-mode:vertical-rl]">
                      {b.title}
                    </span>
                    <span className="relative mt-2 font-mono text-[length:calc(9px*var(--s))] leading-none opacity-80">{Math.max(1, Math.round(hours))}h</span>
                  </button>
                  {/* The ruler under the shelf. */}
                  <span aria-hidden className={`mt-3 w-px bg-[#333] ${labelled ? "h-[10px]" : "h-[5px]"}`} />
                  <span aria-hidden className="mt-1 h-[12px] whitespace-nowrap font-mono text-[9.5px] text-[#666]">
                    {labelled ? `${Math.max(1, Math.round(hours))} h` : ""}
                  </span>
                </div>
              );
            })}
          </div>
          <div aria-hidden className="-mt-[27px] h-px w-full min-w-max bg-[#191919]" />
        </div>
      </div>

      {/* The chosen book, face out under the light. */}
      <div className="relative grid items-center gap-7 px-6 pb-9 pt-8 sm:grid-cols-[180px_1fr] sm:gap-10 sm:px-10 sm:pb-12" aria-live="polite">
        <Link href={`/books/${current.slug}`} className="mx-auto block w-[150px] sm:w-[180px]">
          <span className="relative block aspect-[2/3] overflow-hidden rounded-[3px] border border-[#232323] shadow-[0_30px_50px_-20px_rgba(255,255,255,0.1),0_20px_40px_-10px_rgba(0,0,0,0.9)]">
            {/* eslint-disable-next-line @next/next/no-img-element -- covers come from our CDN at their own size */}
            <img src={current.coverUrl ?? ""} alt={`${current.title} by ${current.author}`} className="absolute inset-0 size-full object-cover" />
          </span>
        </Link>
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#666]">
            {active + 1} of {sorted.length} by length
          </p>
          <h3 className="mt-2 text-[28px] font-medium leading-[1.1] tracking-[-0.045em] text-white sm:text-[34px]">
            {current.title}
          </h3>
          <p className="mt-1.5 text-[14.5px] text-[#a9a9a9]">{current.author}</p>
          <div className="mt-6 max-w-[460px]">
            <div className="flex justify-between font-mono text-[10.5px] text-[#666]">
              <span>{duration(min)}</span>
              <span className="text-[#e8e8e8]">{duration(current.readingMinutes)}</span>
              <span>{duration(max)}</span>
            </div>
            <div className="relative mt-2 h-[3px] rounded-full bg-[#262626]">
              <div className="absolute inset-y-0 left-0 rounded-full bg-[#e8e8e8] transition-[width] duration-500" style={{ width: `${Math.max(2, share * 100)}%` }} />
            </div>
          </div>
          <div className="mt-7 flex items-center gap-2">
            <Link href={`/books/${current.slug}`} className={btn.primary}>
              Start reading
            </Link>
            <button
              type="button"
              onClick={() => setActive(Math.max(0, active - 1))}
              disabled={active === 0}
              className={btn.secondary}
            >
              Shorter
            </button>
            <button
              type="button"
              onClick={() => setActive(Math.min(sorted.length - 1, active + 1))}
              disabled={active === sorted.length - 1}
              className={btn.secondary}
            >
              Longer
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
