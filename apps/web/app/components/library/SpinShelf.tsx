"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { duration, type BookCard } from "../../lib/library";

const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';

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
      aria-labelledby="spin-shelf"
      className="relative overflow-hidden rounded-[22px] bg-[linear-gradient(#f7f5f0,#e6e1d6)] sm:rounded-[28px]"
      onMouseEnter={() => (paused.current = true)}
      onMouseLeave={() => (paused.current = false)}
      onFocus={() => (paused.current = true)}
      onBlur={() => (paused.current = false)}
    >
      <div className="relative z-10 flex flex-col gap-3 px-6 pt-8 sm:flex-row sm:items-end sm:justify-between sm:px-10 sm:pt-11">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#8a8478]">Shelf 03 · round and round</p>
          <h2 id="spin-shelf" className="mt-3 text-[38px] leading-none tracking-[-0.05em] text-[#151410] sm:text-[56px]">
            Can&apos;t choose?
            <br />
            <span className="text-[#9b958a]">Spin the shelf.</span>
          </h2>
        </div>
        <p className="max-w-[300px] text-[13.5px] leading-5 text-[#6b665c]">
          Turn it with the arrows, click a book to bring it round, or press Spin and read whatever stops in front of you.
        </p>
      </div>

      {/* The front book's title, written large on the wall behind the drum. */}
      <p
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-[46%] -translate-y-1/2 overflow-hidden whitespace-nowrap text-center text-[88px] leading-none tracking-[-0.04em] text-transparent [-webkit-text-stroke:1px_rgba(21,20,16,0.13)] sm:text-[170px]"
        style={{ fontFamily: SERIF }}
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
              <span className="relative block aspect-[2/3] overflow-hidden rounded-[3px] bg-[#d6d0c4] shadow-[0_24px_30px_-20px_rgba(30,25,15,0.6)]">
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
        <div aria-hidden className="pointer-events-none absolute inset-x-[12%] bottom-[12px] h-[36px] rounded-[50%] bg-[radial-gradient(closest-side,rgba(40,30,15,0.18),rgba(40,30,15,0))] sm:bottom-[22px]" />
      </div>

      <div className="relative flex flex-col gap-5 border-t border-[#d8d2c5] px-6 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-10" aria-live="polite">
        <div className="min-w-0">
          <Link href={`/books/${current.slug}`} className="block truncate text-[20px] tracking-[-0.02em] text-[#151410] hover:underline" style={{ fontFamily: SERIF }}>
            {current.title}
          </Link>
          <p className="mt-0.5 truncate text-[13px] text-[#6b665c]">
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
            className="ml-1 flex h-[40px] items-center gap-2 rounded-full bg-[#151410] px-5 text-[13px] font-medium text-[#f7f5f0] transition-opacity hover:opacity-90 disabled:opacity-60"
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
      className="flex size-[40px] items-center justify-center rounded-full border border-[#cfc8ba] bg-[#fbfaf7] text-[#151410] transition-colors hover:bg-[#151410] hover:text-[#f7f5f0]"
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden style={{ transform: flip ? "scaleX(-1)" : undefined }}>
        <path d="M5 2.5 9.5 7 5 11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
