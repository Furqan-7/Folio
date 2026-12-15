"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { duration, type BookCard } from "../../lib/library";
import { SectionHeading, btn } from "../site/ui";

/**
 * Design 3, "Spin the shelf": covers stand round a slowly turning drum. Bring a book to the front
 * with the arrows or a click, or press Spin and let the shelf choose. The front book's title fills
 * the wall behind it.
 */
export function SpinShelf({ books }: { books: BookCard[] }) {
  const n = books.length;
  const step = 360 / n;
  const [angle, setAngle] = useState(0);
  const [moving, setMoving] = useState<number | null>(null); // transition length in ms while a move runs
  const paused = useRef(false);
  const angleRef = useRef(0);
  angleRef.current = angle;

  // Drift slowly while nobody is using it, unless the reader prefers less motion.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (!paused.current && moving === null) setAngle((a) => a - dt * 0.004);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [moving]);

  if (n < 6) return null;
  const front = (((Math.round(-angle / step) % n) + n) % n) as number;
  const current = books[front]!;

  const moveTo = (target: number, ms: number) => {
    setMoving(ms);
    setAngle(target);
    window.setTimeout(() => setMoving(null), ms);
  };
  const bring = (i: number) => {
    // Shortest way round to put book i at the front.
    const want = -i * step;
    let delta = (want - angleRef.current) % 360;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    moveTo(angleRef.current + delta, 700);
  };
  const spin = () => {
    const pick = Math.floor(Math.random() * n);
    const want = -pick * step;
    let delta = (want - angleRef.current) % 360;
    if (delta > 0) delta -= 360;
    moveTo(angleRef.current + delta - 720, 2600);
  };

  return (
    <section
      aria-label="Spin the shelf"
      className="relative overflow-hidden rounded-[14px] border border-[#1d1d1d] bg-[#0f0f0f] bg-[radial-gradient(70%_60%_at_50%_45%,rgba(255,255,255,0.045),rgba(255,255,255,0))]"
      onMouseEnter={() => (paused.current = true)}
      onMouseLeave={() => (paused.current = false)}
      onFocus={() => (paused.current = true)}
      onBlur={() => (paused.current = false)}
    >
      <div className="relative z-10 flex flex-col gap-3 px-6 pt-8 sm:flex-row sm:items-end sm:justify-between sm:px-10 sm:pt-11">
        <div>
          <p className="mb-5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#666]">Shelf 03 · round and round</p>
          <SectionHeading title="Can't choose?" sub="Spin the shelf." />
        </div>
        <p className="max-w-[300px] text-[14.5px] leading-5 tracking-[-0.01em] text-[#bcbcbc]">
          Turn it with the arrows, click a book to bring it round, or press Spin and read whatever stops in front of you.
        </p>
      </div>

      {/* The front book's title, written large on the wall behind the drum. */}
      <p
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-[46%] -translate-y-1/2 overflow-hidden whitespace-nowrap text-center text-[88px] font-medium leading-none tracking-[-0.05em] text-transparent [-webkit-text-stroke:1px_rgba(255,255,255,0.09)] sm:text-[170px]"
      >
        {current.title}
      </p>

      <div className="relative mt-4 h-[300px] [--r:250px] [--w:100px] [perspective:1300px] sm:mt-2 sm:h-[400px] sm:[--r:380px] sm:[--w:142px]">
        <div
          className="absolute left-1/2 top-[44px] [transform-style:preserve-3d] sm:top-[60px]"
          style={{
            transform: `translateZ(calc(var(--r) * -1)) rotateX(-7deg) rotateY(${angle}deg)`,
            transition: moving ? `transform ${moving}ms cubic-bezier(.2,.7,.15,1)` : "none",
          }}
        >
          {books.map((b, i) => {
            let rel = (((i * step + angle) % 360) + 360) % 360;
            if (rel > 180) rel -= 360;
            const facing = Math.cos((rel * Math.PI) / 180);
            const isFront = i === front;
            const style = {
              width: "var(--w)",
              marginLeft: "calc(var(--w) / -2)",
              transform: `rotateY(${i * step}deg) translateZ(var(--r))`,
              opacity: Math.max(0, 0.25 + facing * 0.75),
            } as const;
            const cover = (
              <span className="relative block aspect-[2/3] overflow-hidden rounded-[3px] border border-[#232323] bg-[#141414] shadow-[0_24px_30px_-18px_rgba(0,0,0,0.95)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- covers come from our CDN at their own size */}
                <img src={b.coverUrl ?? ""} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />
                <span aria-hidden className="absolute inset-y-0 left-0 w-[7%] bg-[linear-gradient(90deg,rgba(0,0,0,0.35),rgba(255,255,255,0.15),rgba(0,0,0,0))]" />
              </span>
            );
            return isFront ? (
              <Link key={b.id} href={`/books/${b.slug}`} aria-label={`Open ${b.title} by ${b.author}`} className="absolute top-0 [backface-visibility:hidden]" style={style}>
                {cover}
              </Link>
            ) : (
              <button
                key={b.id}
                type="button"
                tabIndex={-1}
                aria-label={`Bring ${b.title} to the front`}
                onClick={() => bring(i)}
                className="absolute top-0 cursor-pointer [backface-visibility:hidden]"
                style={style}
              >
                {cover}
              </button>
            );
          })}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-x-[12%] bottom-[12px] h-[36px] rounded-[50%] bg-[radial-gradient(closest-side,rgba(255,255,255,0.06),rgba(255,255,255,0))] sm:bottom-[22px]" />
      </div>

      <div className="relative flex flex-col gap-5 border-t border-[#191919] px-6 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-10" aria-live="polite">
        <div className="min-w-0">
          <Link href={`/books/${current.slug}`} className="block truncate text-[19px] font-medium tracking-[-0.035em] text-white hover:underline">
            {current.title}
          </Link>
          <p className="mt-0.5 truncate text-[13px] text-[#8a8a8a]">
            {current.author} · {duration(current.readingMinutes)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Round label="Turn left" onClick={() => bring(front + 1)} flip />
          <Round label="Turn right" onClick={() => bring(front - 1 + n)} />
          <button
            type="button"
            onClick={spin}
            disabled={moving !== null}
            className={`${btn.primary} ml-1 gap-2 rounded-full px-5`}
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M13.5 8A5.5 5.5 0 1 1 11.8 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <path d="M12.2 1.5v3h-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Spin
          </button>
        </div>
      </div>
    </section>
  );
}

function Round({ label, onClick, flip = false }: { label: string; onClick: () => void; flip?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`${btn.secondary} size-[36px] rounded-full px-0`}
    >
      <svg viewBox="0 0 14 14" fill="none" aria-hidden className="size-[15px] shrink-0" style={{ transform: flip ? "scaleX(-1)" : undefined }}>
        <path d="M5 2.5 9.5 7 5 11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
