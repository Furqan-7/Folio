"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import type { BookCard } from "../../lib/library";

/**
 * Covers on a curved wall: the chosen book faces you flat, the rest turn in toward you on either
 * side and fade off the edges. Arrows, the keyboard, a swipe or a click on a side cover moves it.
 */
export function CoverCarousel({ books, title, sub }: { books: BookCard[]; title: string; sub: string }) {
  const n = books.length;
  const [active, setActive] = useState(Math.floor(n / 2));
  const start = useRef<number | null>(null);
  const swiped = useRef(false);
  const go = useCallback((to: number) => setActive(((to % n) + n) % n), [n]);
  if (n < 3) return null;
  const current = books[active]!;

  return (
    <section aria-labelledby="cover-carousel" className="mt-6 overflow-hidden rounded-[22px] bg-[#ececec] sm:mt-8 sm:rounded-[28px]">
      <div className="flex flex-col gap-2 px-6 pt-7 sm:flex-row sm:items-end sm:justify-between sm:px-10 sm:pt-10">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#7a7a7a]">Face out</p>
          <h2 id="cover-carousel" className="mt-2 text-[24px] font-medium tracking-[-0.045em] text-[#161616] sm:text-[28px]">
            {title}
          </h2>
        </div>
        <p className="max-w-[320px] text-[13px] leading-5 text-[#5a5a5a]">{sub}</p>
      </div>

      <div
        role="group"
        aria-roledescription="carousel"
        aria-label={title}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") (e.preventDefault(), go(active - 1));
          if (e.key === "ArrowRight") (e.preventDefault(), go(active + 1));
        }}
        onPointerDown={(e) => (start.current = e.clientX)}
        onPointerUp={(e) => {
          if (start.current === null) return;
          const dx = e.clientX - start.current;
          start.current = null;
          swiped.current = Math.abs(dx) > 40;
          if (swiped.current) go(active + (dx < 0 ? 1 : -1));
        }}
        onClickCapture={(e) => {
          // A swipe that ends on a cover moves the wall; it should not also open or pick that cover.
          if (swiped.current) (e.preventDefault(), e.stopPropagation(), (swiped.current = false));
        }}
        className="relative h-[300px] touch-pan-y select-none outline-none [--gap:118px] [--w:124px] [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)] [perspective:1100px] focus-visible:ring-2 focus-visible:ring-[#161616]/30 sm:h-[400px] sm:[--gap:196px] sm:[--w:168px]"
      >
        {books.map((b, i) => {
          let d = i - active;
          if (d > n / 2) d -= n;
          if (d < -n / 2) d += n;
          const far = Math.abs(d);
          const hidden = far > 4;
          const style = {
            width: "var(--w)",
            marginLeft: "calc(var(--w) / -2)",
            transform: `translateX(calc(${d} * var(--gap) + ${Math.sign(d) * Math.min(far, 3) * 6}px)) translateZ(${Math.min(far, 3) * 46}px) rotateY(${-Math.sign(d) * Math.min(far * 24, 48)}deg)`,
            zIndex: 10 - far,
            opacity: hidden ? 0 : 1,
          } as const;
          const cover = (
            <span className="relative block aspect-[2/3] overflow-hidden rounded-[3px] bg-[#d9d9d9] shadow-[0_22px_34px_-18px_rgba(0,0,0,0.55)]">
              {b.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- covers come from our CDN at their own size
                <img src={b.coverUrl} alt="" draggable={false} loading={far > 2 ? "lazy" : "eager"} className="absolute inset-0 size-full object-cover" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center bg-[#1a1a1a] p-3 text-center text-[13px] text-white">{b.title}</span>
              )}
              <span aria-hidden className="absolute inset-y-0 left-0 w-[6%] bg-[linear-gradient(90deg,rgba(0,0,0,0.35),rgba(255,255,255,0.15),rgba(0,0,0,0))]" />
            </span>
          );
          return d === 0 ? (
            <Link
              key={b.id}
              href={`/books/${b.slug}`}
              aria-label={`${b.title} by ${b.author}`}
              className="absolute left-1/2 top-[34px] transition-[transform,opacity] duration-500 ease-[cubic-bezier(.2,.7,.2,1)] sm:top-[44px]"
              style={style}
            >
              {cover}
            </Link>
          ) : (
            <button
              key={b.id}
              type="button"
              tabIndex={-1}
              aria-hidden={hidden}
              aria-label={`Show ${b.title}`}
              onClick={() => go(active + d)}
              className="absolute left-1/2 top-[34px] cursor-pointer transition-[transform,opacity] duration-500 ease-[cubic-bezier(.2,.7,.2,1)] sm:top-[44px]"
              style={style}
            >
              {cover}
            </button>
          );
        })}
        {/* Soft floor shadow under the arc. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-[10%] bottom-[22px] h-[30px] rounded-[50%] bg-[radial-gradient(closest-side,rgba(0,0,0,0.12),rgba(0,0,0,0))] sm:bottom-[34px]" />
      </div>

      <div className="flex items-center justify-between gap-4 px-6 pb-7 sm:px-10 sm:pb-9">
        <div className="min-w-0" aria-live="polite">
          <Link href={`/books/${current.slug}`} className="block truncate text-[15px] font-medium tracking-[-0.02em] text-[#161616] hover:underline">
            {current.title}
          </Link>
          <p className="truncate text-[12.5px] text-[#666]">{current.author}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="mr-1 font-mono text-[11px] text-[#8a8a8a]">
            {active + 1} / {n}
          </span>
          <Arrow dir={-1} onClick={() => go(active - 1)} />
          <Arrow dir={1} onClick={() => go(active + 1)} />
        </div>
      </div>
    </section>
  );
}

function Arrow({ dir, onClick }: { dir: 1 | -1; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir < 0 ? "Previous book" : "Next book"}
      className="flex size-[36px] items-center justify-center rounded-full border border-[#cfcfcf] bg-white text-[#161616] transition-colors hover:bg-[#161616] hover:text-white"
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden style={{ transform: dir < 0 ? "scaleX(-1)" : undefined }}>
        <path d="M5 2.5 9.5 7 5 11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
