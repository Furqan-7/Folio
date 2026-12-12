"use client";
import { useState } from "react";
import { hoursAndMinutes } from "../../lib/habit";

export interface Series {
  key: string;
  label: string;
  /** Greys from the design system; the series also differ by position (stacked bottom to top) and in the legend. */
  color: string;
}

const fmtDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * Stacked daily bars on one axis, with a hover/focus tooltip and a table view. One series needs no
 * legend; two get one.
 */
export function DailyChart({ rows, series, label, unit = "count" }: { rows: ({ date: string } & Record<string, number | string>)[]; series: Series[]; label: string; unit?: "count" | "minutes" }) {
  const format = unit === "minutes" ? hoursAndMinutes : (n: number) => n.toLocaleString("en-IN");
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const total = (r: (typeof rows)[number]) => series.reduce((s, x) => s + Number(r[x.key] ?? 0), 0);
  const max = Math.max(...rows.map(total), 1);
  const H = 150;
  const gap = rows.length > 60 ? 1 : rows.length > 20 ? 2 : 4;
  const ticks = [0, Math.floor((rows.length - 1) / 2), rows.length - 1];

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-4 flex gap-5 text-[12px] text-[#a9a9a9]">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span className="size-[9px] rounded-[2px]" style={{ background: s.color }} aria-hidden />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      {table ? (
        <div className="max-h-[280px] overflow-y-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="sticky top-0 bg-[#141414]">
              <tr className="font-mono text-[10.5px] text-[#666]">
                <th className="py-1 font-normal">Day (UTC)</th>
                {series.map((s) => (
                  <th key={s.key} className="py-1 text-right font-normal">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.date} className="border-t border-[#191919]">
                  <td className="py-1.5 text-[#a9a9a9]">{fmtDay(r.date)}</td>
                  {series.map((s) => (
                    <td key={s.key} className="py-1.5 text-right tabular-nums text-[#e8e8e8]">
                      {format(Number(r[s.key] ?? 0))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <p className="mb-1 font-mono text-[10px] text-[#555]">{format(max)}</p>
          <div className="flex h-[150px] items-end border-b border-[#2b2b2b]" style={{ gap }} role="img" aria-label={label}>
            {rows.map((r, i) => {
              const t = total(r);
              return (
                <button
                  key={r.date}
                  type="button"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  aria-label={`${fmtDay(r.date)}: ${series.map((s) => `${s.label} ${format(Number(r[s.key] ?? 0))}`).join(", ")}`}
                  className="flex h-full min-w-0 flex-1 flex-col-reverse items-stretch"
                >
                  {t === 0 ? (
                    <span className="block h-[2px] bg-[#1c1c1c]" />
                  ) : (
                    series.map((s, k) => {
                      const v = Number(r[s.key] ?? 0);
                      if (!v) return null;
                      const top = series.slice(k + 1).every((x) => !Number(r[x.key] ?? 0));
                      return (
                        <span
                          key={s.key}
                          className={`block transition-opacity ${top ? "rounded-t-[3px]" : ""} ${hover !== null && hover !== i ? "opacity-60" : ""}`}
                          style={{ height: `${Math.max(2, (v / max) * H)}px`, background: s.color, marginTop: k ? 0 : undefined, borderTop: k ? "2px solid #141414" : undefined }}
                        />
                      );
                    })
                  )}
                </button>
              );
            })}
          </div>
          <div className="relative mt-2 h-[12px] font-mono text-[10px] text-[#666]">
            {ticks.map((i) => (
              <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap first:translate-x-0 last:-translate-x-full" style={{ left: `${(i / Math.max(rows.length - 1, 1)) * 100}%` }}>
                {fmtDay(rows[i]!.date)}
              </span>
            ))}
          </div>
          {hover !== null && (
            <div
              className="pointer-events-none absolute top-0 z-10 min-w-[140px] rounded-[6px] border border-[#2b2b2b] bg-[#141414] px-2.5 py-2 text-[12px] text-white shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)]"
              style={{ left: `clamp(0px, calc(${((hover + 0.5) / rows.length) * 100}% - 70px), calc(100% - 150px))` }}
            >
              <p className="font-mono text-[10.5px] text-[#8a8a8a]">{fmtDay(rows[hover]!.date)}</p>
              {series.map((s) => (
                <p key={s.key} className="mt-1 flex items-center justify-between gap-4">
                  <span className="flex items-center gap-1.5 text-[#a9a9a9]">
                    {series.length > 1 && <span className="size-[7px] rounded-[2px]" style={{ background: s.color }} aria-hidden />}
                    {s.label}
                  </span>
                  <span className="tabular-nums">{format(Number(rows[hover]![s.key] ?? 0))}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
      <button type="button" onClick={() => setTable((v) => !v)} className="mt-3 font-mono text-[10.5px] text-[#8a8a8a] underline decoration-[#444] underline-offset-[3px] hover:text-white">
        {table ? "Show as chart" : "Show as table"}
      </button>
    </div>
  );
}
