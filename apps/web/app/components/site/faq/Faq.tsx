"use client";
import { useRef, useState } from "react";
import { btn, container, SectionHeading } from "../ui";
import { useScrollProgress } from "../useScroll";
import { FAQS } from "./shared";

const EASE = "ease-[cubic-bezier(.2,.8,.2,1)]";
const DEPTH = 4;

export function Faq() {
  const deck = useRef<HTMLDivElement>(null);
  const fan = useScrollProgress(deck, { from: 0.9, to: 0.45 });
  const [top, setTop] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const n = FAQS.length;

  const go = (i: number) => {
    setFlipped(false);
    setTop(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <section className={container}>
      <SectionHeading center title="Questions, answered." sub="Turn the cards." />

      <dl className="sr-only">
        {FAQS.map((f) => (
          <div key={f.q}>
            <dt>{f.q}</dt>
            <dd>{f.a}</dd>
          </div>
        ))}
      </dl>

      <div className="mx-auto mt-[80px] max-w-[580px]">
        <div ref={deck} aria-hidden className="relative h-[300px]">
          {FAQS.map((f, i) => {
            const k = i - top; // 0: the top card; negative: already thrown
            if (k > DEPTH) return null;
            const thrown = k < 0;
            const isTop = k === 0;
            const sway = (i % 2 ? -1 : 1) * Math.min(k, DEPTH) * 1.4 * fan;
            const transform = thrown
              ? "translate(-130%, 40px) rotate(-14deg)"
              : `translateY(${k * 20 * fan}px) rotate(${sway}deg) scale(${1 - k * 0.035})`;
            return (
              <div
                key={f.q}
                className={`absolute inset-0 transition-[transform,opacity] duration-500 ${EASE} ${thrown ? "pointer-events-none opacity-0" : "opacity-100"}`}
                style={{ transform, zIndex: n - i }}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => isTop && setFlipped((v) => !v)}
                  className={`relative block size-full cursor-pointer text-left transition-transform duration-[650ms] ${EASE} [transform-style:preserve-3d]`}
                  style={{ transform: `perspective(1400px) rotateY(${isTop && flipped ? 180 : 0}deg)` }}
                >
                  {/* Front: the question */}
                  <div className="absolute inset-0 flex flex-col rounded-[16px] border border-[#303030] bg-[#151515] p-7 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.95)] [backface-visibility:hidden]">
                    <div className="flex justify-between font-mono text-[11px] text-[#666]">
                      <span>Q {String(i + 1).padStart(2, "0")}</span>
                      <span>
                        {String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
                      </span>
                    </div>
                    <div className="mt-3 border-t border-[#262626]" />
                    <p className="mt-auto text-[27px] font-medium leading-[34px] tracking-[-0.035em] text-white">{f.q}</p>
                    <p className="mt-6 font-mono text-[11px] text-[#555]">Tap the card for the answer</p>
                  </div>
                  {/* Back: the answer, on a ruled index card */}
                  <div
                    className="absolute inset-0 flex flex-col rounded-[16px] border border-[#3a3a3a] bg-[#1a1a1a] p-7 [backface-visibility:hidden] [transform:rotateY(180deg)]"
                    style={{ backgroundImage: "repeating-linear-gradient(180deg, transparent 0 23px, #222 23px 24px)", backgroundPosition: "0 62px" }}
                  >
                    <div className="flex justify-between font-mono text-[11px] text-[#666]">
                      <span>A {String(i + 1).padStart(2, "0")}</span>
                      <span>
                        {String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
                      </span>
                    </div>
                    <p className="mt-5 text-[14.5px] leading-[24px] tracking-[-0.01em] text-[#d0d0d0]">{f.a}</p>
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        {/* The fanned cards hang up to ~90px below the deck; keep the controls clear of them and on top. */}
        <div className="relative z-20 mt-[112px] flex items-center justify-between gap-3">
          <button type="button" onClick={() => go(top - 1)} disabled={top === 0} className={btn.secondary}>
            Back
          </button>
          <div className="hidden items-center gap-2 sm:flex">
            {FAQS.map((f, i) => (
              <button
                key={f.q}
                type="button"
                aria-label={`Question ${i + 1}: ${f.q}`}
                aria-current={i === top}
                onClick={() => go(i)}
                className="flex size-[18px] items-center justify-center"
              >
                <span className={`block size-[6px] rounded-full transition-colors duration-300 ${i === top ? "bg-[#e8e8e8]" : "bg-[#333]"}`} />
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setFlipped((v) => !v)} className={btn.secondary}>
              {flipped ? "Question" : "Answer"}
            </button>
            <button type="button" onClick={() => go(top === n - 1 ? 0 : top + 1)} className={btn.primary}>
              {top === n - 1 ? "Start over" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
