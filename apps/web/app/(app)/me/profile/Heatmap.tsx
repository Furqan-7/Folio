"use client";
import { useEffect, useMemo, useRef, useState } from "react";

/**
 * A year of reading, one square per day, GitHub style. Brightness is minutes read and listened
 * that day; days a streak freeze covered get a dashed outline instead of a fill.
 */

const CELL = 11;
const GAP = 3;
const STEP = CELL + GAP;
const LEFT = 30;
const TOP = 18;

/** Sequential steps of one neutral hue on the dark surface: brighter is more. */
const LEVELS = [
  { min: 0, fill: "#1c1c1c", label: "None" },
  { min: 0.1, fill: "#3d3d3d", label: "Under 10 min" },
  { min: 10, fill: "#6b6b6b", label: "10–19 min" },
  { min: 20, fill: "#a9a9a9", label: "20–44 min" },
  { min: 45, fill: "#ececec", label: "45 min or more" },
];
const levelOf = (m: number) => [...LEVELS].reverse().find((l) => m >= l.min && (l.min > 0 || m === 0)) ?? LEVELS[0]!;

const DAY_MS = 86_400_000;
const parse = (d: string) => Date.parse(`${d}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const fmt = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(parse(d)).toLocaleDateString("en-IN", { timeZone: "UTC", ...opts });

export function Heatmap({ from, to, days, frozen }: { from: string; to: string; days: { date: string; read: number; listen: number }[]; frozen: string[] }) {
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const frozenSet = useMemo(() => new Set(frozen), [frozen]);
  const [hover, setHover] = useState<{ date: string; x: number; y: number } | null>(null);
  const [table, setTable] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  const cells = useMemo(() => {
    const out: { date: string; col: number; row: number }[] = [];
    for (let t = parse(from), i = 0; t <= parse(to); t += DAY_MS, i++) out.push({ date: iso(t), col: Math.floor(i / 7), row: i % 7 });
    return out;
  }, [from, to]);
  const weeks = (cells.at(-1)?.col ?? 0) + 1;
  const width = LEFT + weeks * STEP;
  const height = TOP + 7 * STEP;
  const months = cells.filter((c) => c.row === 0 && (c.col === 0 || fmt(c.date, { month: "short" }) !== fmt(iso(parse(c.date) - 7 * DAY_MS), { month: "short" })));

  const activeDays = days.filter((d) => d.read + d.listen > 0);
  const totalMin = activeDays.reduce((a, d) => a + d.read + d.listen, 0);

  useEffect(() => {
    // Most recent weeks first on narrow screens.
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, []);

  const hovered = hover ? byDate.get(hover.date) : null;
  return (
    <div>
      <div ref={scroller} className="relative overflow-x-auto pb-2">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Reading heatmap from ${fmt(from, { day: "numeric", month: "long", year: "numeric" })} to ${fmt(to, { day: "numeric", month: "long", year: "numeric" })}: ${activeDays.length} days with reading or listening, ${Math.round(totalMin)} minutes in all.`}
          onPointerLeave={() => setHover(null)}
          className="block"
        >
          {months.map((m) => (
            <text key={m.date} x={LEFT + m.col * STEP} y={10} className="fill-[#666] font-mono text-[9.5px]">
              {fmt(m.date, { month: "short" })}
            </text>
          ))}
          {["Mon", "", "Wed", "", "Fri", "", ""].map((d, i) =>
            d ? (
              <text key={d} x={0} y={TOP + i * STEP + CELL - 2} className="fill-[#666] font-mono text-[9.5px]">
                {d}
              </text>
            ) : null,
          )}
          {cells.map((c) => {
            const d = byDate.get(c.date);
            const minutes = d ? d.read + d.listen : 0;
            const isFrozen = frozenSet.has(c.date) && minutes === 0;
            const x = LEFT + c.col * STEP;
            const y = TOP + c.row * STEP;
            return (
              <g key={c.date} onPointerEnter={() => setHover({ date: c.date, x, y })}>
                {/* Larger invisible hit target than the square itself. */}
                <rect x={x - GAP / 2} y={y - GAP / 2} width={STEP} height={STEP} fill="transparent" />
                {isFrozen ? (
                  <rect x={x + 0.5} y={y + 0.5} width={CELL - 1} height={CELL - 1} rx={2.5} fill="none" stroke="#8a8a8a" strokeDasharray="2 1.5" />
                ) : (
                  <rect x={x} y={y} width={CELL} height={CELL} rx={2.5} fill={levelOf(minutes).fill} />
                )}
                {c.date === to && <rect x={x - 1.5} y={y - 1.5} width={CELL + 3} height={CELL + 3} rx={3.5} fill="none" stroke="#e8e8e8" strokeWidth={1} />}
              </g>
            );
          })}
        </svg>
        {hover && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-[7px] border border-[#2b2b2b] bg-[#161616] px-2.5 py-1.5 text-[11.5px] leading-[17px] text-[#e8e8e8] shadow-[0_6px_20px_rgba(0,0,0,0.6)]"
            style={{ left: hover.x + CELL / 2 - (scroller.current?.scrollLeft ?? 0), top: hover.y - 6 }}
          >
            <p className="font-mono text-[10px] text-[#8a8a8a]">{fmt(hover.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</p>
            {hovered && hovered.read + hovered.listen > 0 ? (
              <p>
                {hovered.read > 0 && `${Math.round(hovered.read)} min read`}
                {hovered.read > 0 && hovered.listen > 0 && " · "}
                {hovered.listen > 0 && `${Math.round(hovered.listen)} min listened`}
              </p>
            ) : frozenSet.has(hover.date) ? (
              <p>Freeze used: the streak carried on</p>
            ) : (
              <p className="text-[#8a8a8a]">No reading</p>
            )}
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#666]" aria-hidden>
          Less
          {LEVELS.map((l) => (
            <span key={l.fill} title={l.label} className="inline-block size-[11px] rounded-[2.5px]" style={{ background: l.fill }} />
          ))}
          More
          <span className="ml-3 inline-block size-[11px] rounded-[2.5px] border border-dashed border-[#8a8a8a]" />
          Freeze
        </div>
        <button type="button" onClick={() => setTable((v) => !v)} className="font-mono text-[10.5px] text-[#8a8a8a] underline decoration-[#444] underline-offset-[3px] hover:text-white" aria-expanded={table}>
          {table ? "Hide table" : "Show as table"}
        </button>
      </div>
      {table && (
        <div className="mt-3 max-h-[260px] overflow-y-auto rounded-[8px] border border-[#232323]">
          {activeDays.length === 0 ? (
            <p className="px-3 py-3 text-[12.5px] text-[#8a8a8a]">No reading or listening in this period yet.</p>
          ) : (
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead className="sticky top-0 bg-[#131313]">
                <tr className="font-mono text-[10.5px] text-[#666]">
                  <th className="px-3 py-2 font-normal">Day</th>
                  <th className="px-3 py-2 font-normal">Read</th>
                  <th className="px-3 py-2 font-normal">Listened</th>
                </tr>
              </thead>
              <tbody>
                {[...activeDays].reverse().map((d) => (
                  <tr key={d.date} className="border-t border-[#1c1c1c] text-[#d6d6d6]">
                    <td className="px-3 py-1.5">{fmt(d.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</td>
                    <td className="px-3 py-1.5 tabular-nums">{d.read ? `${Math.round(d.read)} min` : "—"}</td>
                    <td className="px-3 py-1.5 tabular-nums">{d.listen ? `${Math.round(d.listen)} min` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
