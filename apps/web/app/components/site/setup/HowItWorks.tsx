"use client";
import { useRef } from "react";
import { container, delay, reveal, SectionHeading } from "../ui";
import { useScrollProgress } from "../useScroll";
import { STEPS } from "./shared";

export function HowItWorks() {
  const track = useRef<HTMLDivElement>(null);
  const p = useScrollProgress(track, { from: 0.8, to: 0.35 });
  const n = STEPS.length;

  return (
    <section className={container}>
      <SectionHeading title="Three steps." sub="Then it becomes a habit." />
      <div ref={track} className="relative mt-[80px]">
        {/* The track: a dashed hairline, drawn over by a glowing line as you scroll. */}
        <div aria-hidden className="absolute left-[6px] right-0 top-[6px] hidden h-px md:block">
          <div className="h-px bg-[repeating-linear-gradient(90deg,#2a2a2a_0_3px,transparent_3px_8px)]" />
          <div
            className="absolute left-0 top-0 h-px bg-[#e8e8e8] shadow-[0_0_8px_rgba(255,255,255,0.35)]"
            style={{ width: `${p * 100}%` }}
          />
        </div>
        <ol className="relative grid gap-14 md:grid-cols-3 md:gap-0">
          {STEPS.map((s, i) => {
            const on = p >= i / n || p === 1;
            return (
              <li key={s.title} className="md:pr-10">
                <span
                  aria-hidden
                  className={`relative block size-[13px] rounded-full border transition-colors duration-300 ${
                    on ? "border-[#e8e8e8] bg-[#e8e8e8] shadow-[0_0_12px_4px_rgba(255,255,255,0.35)]" : "border-[#333] bg-[#0f0f0f]"
                  }`}
                />
                <p
                  aria-hidden
                  className="mt-8 text-[64px] font-medium leading-none tracking-[-0.05em] text-transparent transition-[-webkit-text-stroke-color] duration-500"
                  style={{ WebkitTextStroke: `1px ${on ? "#9a9a9a" : "#333"}` }}
                >
                  {String(i + 1).padStart(2, "0")}
                </p>
                <h3 className={`mt-6 text-[20px] font-medium tracking-[-0.035em] text-white ${reveal(on)}`} style={delay(on, 0)}>
                  {s.title}
                </h3>
                <p className={`mt-3 max-w-[300px] text-[13.5px] leading-[21px] text-[#a8a8a8] ${reveal(on)}`} style={delay(on, 1)}>
                  {s.body}
                </p>
                <p className={`mt-4 font-mono text-[11px] text-[#666] ${reveal(on)}`} style={delay(on, 2)}>
                  {s.caption}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
