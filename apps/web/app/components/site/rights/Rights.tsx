"use client";
import { useRef } from "react";
import { clamp01, r2 } from "../objects/dither";
import { CellGrid, Check, container, SectionHeading } from "../ui";
import { useScrollProgress } from "../useScroll";

const START = 1880;
const END = 2040;
const W = 1000;
const X0 = 150;
const X1 = 980;
const x = (year: number) => r2(X0 + ((year - START) / (END - START)) * (X1 - X0));
const mono = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 10.5 };

/**
 * The copyright clock: a hairline ruler of years with two tracks, one per country.
 * India: an author who died in 1950 is protected for 60 more years, so the line runs to 2010.
 * US: the books published in or before (this year − 96) light up.
 * `year` and the cutoffs come from the server, from the same rules the importer uses.
 */
export function Rights({ year, usCutoff, indiaLastDeath }: { year: number; usCutoff: number; indiaLastDeath: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const p = useScrollProgress(ref, { from: 0.85, to: 0.3 });
  const died = 1950;
  const india = clamp01(p / 0.6);
  const indiaFree = p > 0.62;
  const us = clamp01((p - 0.35) / 0.55);

  return (
    <section className={container}>
      <SectionHeading
        title="Only books we may share."
        sub="Checked for India and the US."
        lead={
          <>
            A book goes live only when it is public domain in both countries, or carries an open license. Translators count too: a
            translation is protected by its translator’s own copyright.
          </>
        }
      />
      <div ref={ref} className="mt-[80px] border-y border-[#191919] py-10">
        {/* Phones get the same two tracks as plain bars: the full ruler is unreadable that small. */}
        <div className="space-y-10 md:hidden" aria-hidden>
          <Track name="India" rule="life + 60 years" left={`author dies, ${died}`} right={`free from ${died + 61}`} p={india} on={indiaFree} />
          <Track name="US" rule="published 96+ years ago" left="earlier books" right={`${usCutoff}, free in ${year}`} p={us} on={us > 0.05} fromRight />
        </div>
        <svg viewBox={`0 0 ${W} 250`} className="hidden h-auto w-full md:block" role="img" aria-label={`In India a book is free 60 years after its author's death year. In the US, books published in ${usCutoff} or earlier are free in ${year}.`}>
          {/* Ruler */}
          <line x1={X0} x2={X1} y1="216" y2="216" stroke="#2a2a2a" />
          {Array.from({ length: (END - START) / 10 + 1 }, (_, i) => START + i * 10).map((yr) => (
            <g key={yr}>
              <line x1={x(yr)} x2={x(yr)} y1="216" y2={yr % 40 === 0 ? 206 : 211} stroke={yr % 40 === 0 ? "#444" : "#2a2a2a"} />
              {yr % 40 === 0 && (
                <text x={x(yr)} y="236" textAnchor="middle" fill="#555" {...mono}>
                  {yr}
                </text>
              )}
            </g>
          ))}
          {/* Today */}
          <line x1={x(year)} x2={x(year)} y1="34" y2="216" stroke="#3a3a3a" strokeDasharray="2 4" />
          <text x={x(year)} y="24" textAnchor="middle" fill="#7a7a7a" {...mono}>
            today, {year}
          </text>

          {/* India track */}
          <text x="0" y="74" fill="#a8a8a8" {...mono}>
            India
          </text>
          <text x="0" y="90" fill="#555" {...mono}>
            life + 60 years
          </text>
          <line x1={x(died)} x2={x(died + 60)} y1="78" y2="78" stroke="#262626" strokeDasharray="3 5" />
          <line
            x1={x(died)}
            x2={r2(x(died) + (x(died + 60) - x(died)) * india)}
            y1="78"
            y2="78"
            stroke="#e8e8e8"
            style={{ filter: "drop-shadow(0 0 4px rgba(255,255,255,0.45))" }}
          />
          <circle cx={x(died)} cy="78" r="4" fill="#0f0f0f" stroke="#e8e8e8" />
          <text x={x(died)} y="62" textAnchor="middle" fill="#8a8a8a" {...mono}>
            author dies, {died}
          </text>
          <g className="transition-opacity duration-500" opacity={indiaFree ? 1 : 0.15}>
            <line x1={x(died + 61)} x2={x(died + 61)} y1="70" y2="86" stroke="#e8e8e8" />
            <text x={x(died + 61) + 8} y="82" fill="#e8e8e8" {...mono}>
              free from {died + 61}
            </text>
          </g>

          {/* US track */}
          <text x="0" y="154" fill="#a8a8a8" {...mono}>
            US
          </text>
          <text x="0" y="170" fill="#555" {...mono}>
            published 96+ years ago
          </text>
          <line x1={x(START)} x2={x(usCutoff)} y1="158" y2="158" stroke="#262626" strokeDasharray="3 5" />
          <line
            x1={r2(x(usCutoff) - (x(usCutoff) - x(START)) * us)}
            x2={x(usCutoff)}
            y1="158"
            y2="158"
            stroke="#e8e8e8"
            style={{ filter: "drop-shadow(0 0 4px rgba(255,255,255,0.45))" }}
          />
          <path d={`M ${x(usCutoff)} 150 v 16`} stroke="#e8e8e8" />
          <text x={x(usCutoff)} y="142" textAnchor="middle" fill={us > 0.05 ? "#e8e8e8" : "#555"} className="transition-[fill] duration-500" {...mono}>
            {usCutoff} or earlier
          </text>
          <line x1={x(usCutoff) + 6} x2={x(year) - 6} y1="186" y2="186" stroke="#333" />
          <text x={r2((x(usCutoff) + x(year)) / 2)} y="200" textAnchor="middle" fill="#666" {...mono}>
            96 years
          </text>
        </svg>
        <p className="mt-6 font-mono text-[11px] text-[#666]">
          In {year}: free in India if every author and translator died in {indiaLastDeath} or earlier; free in the US if published in {usCutoff} or earlier.
        </p>
      </div>

      <div className="mt-[72px]">
        <CellGrid
          cells={[
            { t: "Public domain or open license", b: "Every book records where it came from and the license it is shared under." },
            { t: "Translators checked too", b: "A translation is checked against its translator’s dates as well as the author’s." },
            { t: "Report a book", b: "Rights holders can report any book through our copyright and takedown page." },
          ].map((c) => (
            <div key={c.t} className="flex gap-3 py-7 md:px-7">
              <Check />
              <div>
                <h3 className="text-[15.5px] font-medium leading-5 tracking-[-0.01em] text-white">{c.t}</h3>
                <p className="mt-1.5 text-[13px] leading-5 text-[#a8a8a8]">{c.b}</p>
              </div>
            </div>
          ))}
        />
      </div>
    </section>
  );
}

function Track(props: { name: string; rule: string; left: string; right: string; p: number; on: boolean; fromRight?: boolean }) {
  return (
    <div className="font-mono text-[11px]">
      <div className="flex items-baseline justify-between">
        <span className="text-[#a8a8a8]">{props.name}</span>
        <span className="text-[#555]">{props.rule}</span>
      </div>
      <div className="relative mt-4 h-px bg-[#262626]">
        <div
          className={`absolute top-0 h-px bg-[#e8e8e8] shadow-[0_0_4px_rgba(255,255,255,0.45)] ${props.fromRight ? "right-0" : "left-0"}`}
          style={{ width: `${r2(props.p * 100)}%` }}
        />
      </div>
      <div className="mt-3 flex justify-between">
        <span className="text-[#8a8a8a]">{props.left}</span>
        <span className={`transition-colors duration-500 ${props.on ? "text-[#e8e8e8]" : "text-[#444]"}`}>{props.right}</span>
      </div>
    </div>
  );
}
