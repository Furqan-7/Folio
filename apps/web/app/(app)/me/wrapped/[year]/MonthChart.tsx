"use client";
import { useState } from "react";
import { hoursAndMinutes } from "../../../../lib/habit";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Minutes per month: one series, one hue, the best month brightest. Hover or focus a bar for its value. */
export function MonthChart({ monthly, best }: { monthly: number[]; best: number | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(...monthly, 1);
  const H = 140;
  return (
    <div>
      {table ? (
        <table className="w-full max-w-[420px] text-left text-[12.5px]">
          <thead>
            <tr className="font-mono text-[10.5px] text-[#666]">
              <th className="py-1 font-normal">Month</th>
              <th className="py-1 text-right font-normal">Time</th>
            </tr>
          </thead>
          <tbody>
            {monthly.map((m, i) => (
              <tr key={i} className="border-t border-[#191919]">
                <td className="py-1.5 text-[#a9a9a9]">{MONTHS[i]}</td>
                <td className="py-1.5 text-right text-[#e8e8e8] tabular-nums">{hoursAndMinutes(m)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative">
          <div className="flex h-[160px] items-end gap-[6px] border-b border-[#2b2b2b]" role="img" aria-label="Time with books each month">
            {monthly.map((m, i) => (
              <button
                key={i}
                type="button"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${MONTHS[i]}: ${hoursAndMinutes(m)}`}
                className="group flex h-full flex-1 items-end"
              >
                <span
                  className={`block w-full rounded-t-[4px] transition-colors ${best === i + 1 ? "bg-[#ececec]" : m ? "bg-[#6b6b6b] group-hover:bg-[#a9a9a9]" : "bg-[#1c1c1c]"}`}
                  style={{ height: `${Math.max(m ? 4 : 2, (m / max) * H)}px` }}
                />
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-[6px] font-mono text-[10px] text-[#666]">
            {MONTHS.map((m) => (
              <span key={m} className="flex-1 text-center">
                {m.charAt(0)}
              </span>
            ))}
          </div>
          {hover !== null && (
            <div className="pointer-events-none absolute -top-2 rounded-[6px] border border-[#2b2b2b] bg-[#141414] px-2.5 py-1.5 text-[12px] text-white shadow-lg" style={{ left: `calc(${((hover + 0.5) / 12) * 100}% - 48px)` }}>
              <span className="font-mono text-[10.5px] text-[#8a8a8a]">{MONTHS[hover]}</span> {hoursAndMinutes(monthly[hover]!)}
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
