import Link from "next/link";
import { btn } from "../site/ui";
import type { Pulse } from "../../lib/habit";
import { StreakMark } from "./HeaderHabit";

/** The streak strip at the top of the library for signed-in readers, or a prompt to set up a habit. */
export function HomeHabit({ pulse }: { pulse: Pulse }) {
  if (!pulse.onboarded) {
    return (
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[#232323] bg-[#141414] px-5 py-4">
        <div>
          <p className="text-[14px] text-white">Set up your reading habit</p>
          <p className="mt-0.5 text-[12.5px] leading-5 text-[#8a8a8a]">Pick the genres you like, a daily time and a goal for the year. It takes a minute.</p>
        </div>
        <Link href="/welcome" className={btn.primary}>
          Set up
        </Link>
      </div>
    );
  }
  const { streak, minutesToday, dailyGoalMinutes: goal } = pulse;
  const pct = goal ? Math.min(100, Math.round((minutesToday / goal) * 100)) : null;
  return (
    <Link href="/me/profile" className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-[12px] border border-[#232323] bg-[#141414] px-5 py-4 hover:border-[#2e2e2e]">
      <span className={`flex items-center gap-2 text-[14px] ${streak.doneToday ? "text-white" : "text-[#a9a9a9]"}`}>
        <StreakMark lit={streak.doneToday} size={14} />
        <span className="tabular-nums">
          {streak.current} {streak.current === 1 ? "day" : "days"}
        </span>
        <span className="text-[12.5px] text-[#666]">
          {streak.doneToday ? "· today counts" : streak.atRisk ? "· read today to keep it" : streak.current ? "" : "· read a minute to start"}
        </span>
      </span>
      <span className="flex min-w-[180px] flex-1 items-center gap-3">
        <span className="font-mono text-[11px] text-[#8a8a8a] tabular-nums">
          {Math.round(minutesToday)}
          {goal ? ` / ${goal}` : ""} min today
        </span>
        {pct !== null && (
          <span className="h-[3px] max-w-[220px] flex-1 overflow-hidden rounded-full bg-[#232323]">
            <span className="block h-full rounded-full bg-[#e8e8e8]" style={{ width: `${pct}%` }} />
          </span>
        )}
      </span>
      <span className="font-mono text-[10.5px] text-[#666]">
        {streak.freezesLeft} {streak.freezesLeft === 1 ? "freeze" : "freezes"} · Progress →
      </span>
    </Link>
  );
}
