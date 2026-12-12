"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { HeartbeatReply } from "../../lib/sessions";
import type { Pulse } from "../../lib/habit";

/** Streak count and the notifications bell in the app header. */
export function HeaderHabit() {
  const [pulse, setPulse] = useState<Pulse | null>(null);
  const path = usePathname();

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/me/pulse", { credentials: "same-origin" });
      if (res.ok) setPulse((await res.json()) as Pulse);
    } catch {
      // Offline: keep what we have.
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, path]);
  useEffect(() => {
    const t = setInterval(load, 120_000);
    const onBeat = (e: Event) => {
      const d = (e as CustomEvent<HeartbeatReply>).detail;
      setPulse((p) => (p ? { ...p, streak: d.streak, minutesToday: d.minutesToday, unread: p.unread + d.newBadges.length } : p));
    };
    const onRead = () => void load();
    window.addEventListener("folio:heartbeat", onBeat);
    window.addEventListener("folio:notifications-read", onRead);
    return () => {
      clearInterval(t);
      window.removeEventListener("folio:heartbeat", onBeat);
      window.removeEventListener("folio:notifications-read", onRead);
    };
  }, [load]);

  if (!pulse) return null;
  const { streak, unread } = pulse;
  const streakLabel = streak.current
    ? `${streak.current}-day streak${streak.doneToday ? ", done for today" : streak.atRisk ? ", read today to keep it" : ""}`
    : "No streak yet. Read today to start one.";
  return (
    <>
      <Link
        href="/me/profile"
        title={streakLabel}
        aria-label={streakLabel}
        className={`flex h-[30px] items-center gap-1.5 rounded-full border px-2.5 font-mono text-[11.5px] tabular-nums transition-colors ${
          streak.doneToday ? "border-[#3a3a3a] bg-[#1b1b1b] text-white" : "border-dashed border-[#333] text-[#8a8a8a] hover:text-white"
        }`}
      >
        <StreakMark lit={streak.doneToday} />
        {streak.current}
      </Link>
      <Link
        href="/me/notifications"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative flex size-[36px] items-center justify-center rounded-[7px] text-[#bcbcbc] hover:bg-[#1a1a1a] hover:text-white"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
          <path d="M4 6.5a4 4 0 1 1 8 0v2.7l1.2 2.1H2.8L4 9.2V6.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M6.5 13.3a1.6 1.6 0 0 0 3 0" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
        {unread > 0 && (
          <span className="absolute right-[5px] top-[5px] flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-white px-[3px] font-mono text-[9px] font-semibold text-[#111]">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
    </>
  );
}

/** A small stacked-pages mark: filled once today counts. */
export function StreakMark({ lit, size = 12 }: { lit: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden>
      <rect x="1.5" y="1.5" width="9" height="9" rx="2" fill={lit ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.2" />
      <path d="M4 6.2 5.4 7.6 8.2 4.6" stroke={lit ? "#111" : "currentColor"} strokeWidth="1.3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
