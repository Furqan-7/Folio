"use client";
import { useEffect, useMemo, useRef } from "react";
import { hash, r2 } from "../objects/dither";
import { CellGrid, Check, container, SectionHeading } from "../ui";
import { useScrollProgress } from "../useScroll";

const WEEKS = 53;
const DAYS = 365;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Day = { level: 0 | 1 | 2 | 3 | 4; freeze: boolean };

/**
 * An example year, made up and fixed: the habit starts patchy and settles in. Missed days right
 * after a good run are covered by a streak freeze (drawn as a ring).
 */
function exampleYear(): Day[] {
  const days: Day[] = [];
  let run = 0;
  let freezes = 0;
  for (let d = 0; d < DAYS; d++) {
    const habit = 0.38 + 0.62 * Math.min(1, d / 250);
    const read = d > DAYS - 70 || hash(d, 3.7) < habit;
    if (read) {
      const level = Math.min(4, 1 + Math.floor(hash(d, 9.1) * 2.6 + (d / DAYS) * 1.4)) as Day["level"];
      days.push({ level, freeze: false });
      run++;
    } else if (run >= 6 && freezes < 4) {
      days.push({ level: 0, freeze: true });
      freezes++;
    } else {
      days.push({ level: 0, freeze: false });
      run = 0;
    }
  }
  return days;
}

function streakAt(days: Day[], end: number) {
  let current = 0;
  let longest = 0;
  let run = 0;
  for (let d = 0; d < end; d++) {
    const day = days[d]!;
    if (day.level > 0) run++;
    else if (!day.freeze) run = 0;
    longest = Math.max(longest, run);
  }
  current = run;
  return { current, longest, read: days.slice(0, end).filter((d) => d.level > 0).length };
}

const FILL = ["#262626", "#4a4a4a", "#7a7a7a", "#b4b4b4", "#ededed"];

export function Streaks() {
  const ref = useRef<HTMLDivElement>(null);
  const p = useScrollProgress(ref, { from: 0.9, to: 0.25 });
  const days = useMemo(exampleYear, []);
  const lit = Math.round(p * DAYS);
  const scroller = useRef<HTMLDivElement>(null);

  // On a narrow screen the year scrolls sideways; start at the most recent weeks.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);
  const stats = streakAt(days, lit);

  const cell = 20;
  const dot = 9;
  const left = 34;
  const top = 22;
  const width = left + WEEKS * cell;
  const height = top + 7 * cell;

  return (
    <section className={container}>
      <SectionHeading
        title="A dot for every day."
        sub="Watch your year fill in."
        lead="Each day you read or listen lights a dot on your profile. Miss one after a good run and a streak freeze keeps your count alive."
      />
      <div ref={ref} className="mt-[80px] border-y border-[#191919] py-10">
        <div ref={scroller} className="overflow-x-auto pb-2 [scrollbar-width:none] md:overflow-visible md:pb-0">
        <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full min-w-[720px]" role="img" aria-label="An example reading year: a grid of dots, one per day, brighter on days with more reading.">
          {MONTHS.map((m, i) => (
            <text key={m} x={r2(left + (i * WEEKS * cell) / 12)} y="10" fill="#555" fontSize="10.5" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
              {m}
            </text>
          ))}
          {["Mon", "Wed", "Fri"].map((d, i) => (
            <text key={d} x="0" y={top + (1 + i * 2) * cell + 9} fill="#555" fontSize="10.5" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
              {d}
            </text>
          ))}
          {days.map((day, d) => {
            const cx = left + Math.floor(d / 7) * cell + cell / 2;
            const cy = top + (d % 7) * cell + cell / 2;
            const on = d < lit;
            const isTip = d === lit - 1 && p < 1;
            if (day.freeze) {
              return <circle key={d} cx={cx} cy={cy} r={dot / 2 - 0.5} fill="none" stroke={on ? "#9a9a9a" : "#262626"} strokeWidth="1" />;
            }
            return (
              <rect
                key={d}
                x={cx - dot / 2}
                y={cy - dot / 2}
                width={dot}
                height={dot}
                rx="2"
                fill={on ? FILL[day.level] : "#1f1f1f"}
                style={isTip ? { filter: "drop-shadow(0 0 6px rgba(255,255,255,0.6))" } : undefined}
              />
            );
          })}
        </svg>
        </div>
        <p className="mt-6 font-mono text-[11px] text-[#666]">
          An example year. Brighter dots mean more time with a book; rings are streak freezes.
        </p>
      </div>

      <div className="grid border-b border-[#191919] md:grid-cols-3">
        {[
          { label: "Current streak", value: stats.current, unit: "days" },
          { label: "Longest streak", value: stats.longest, unit: "days" },
          { label: "Days with a book", value: stats.read, unit: `of ${DAYS}` },
        ].map((s, i) => (
          <div
            key={s.label}
            className={`flex items-baseline justify-between border-[#191919] py-5 md:block md:py-7 ${i ? "border-t md:border-l md:border-t-0 md:pl-8" : ""}`}
          >
            <p className="font-mono text-[11px] text-[#666]">{s.label}</p>
            <p className="text-[24px] md:mt-2 md:text-[34px] font-semibold tabular-nums tracking-[-0.04em] text-white">
              {s.value}
              <span className="ml-2 text-[13px] font-medium tracking-[-0.01em] text-[#7a7a7a]">{s.unit}</span>
            </p>
          </div>
        ))}
      </div>

      <div className="mt-[72px]">
        <CellGrid
          cells={[
            { t: "Streak freeze", b: "One missed day does not wipe out a long streak." },
            { t: "Yearly goal", b: "Set a number of books for the year and see how far along you are." },
            { t: "A profile to share", b: "Your heatmap, shelves and stats on a public page, if you want one." },
          ].map((c) => (
            <div key={c.t} className="flex gap-3 px-0 py-7 md:px-7">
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
