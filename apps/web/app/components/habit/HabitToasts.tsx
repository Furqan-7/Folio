"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { HeartbeatReply } from "../../lib/sessions";

interface Toast {
  id: string;
  title: string;
  body: string;
  href?: string;
}

const SHOWN_KEY = "folio:streak-toast";

/** Small notes when today first counts for the streak, or a badge is earned. */
export function HabitToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const onBeat = (e: Event) => {
      const d = (e as CustomEvent<HeartbeatReply>).detail;
      const add: Toast[] = [];
      if (d.streak.doneToday && localStorage.getItem(SHOWN_KEY) !== d.date) {
        localStorage.setItem(SHOWN_KEY, d.date);
        add.push({
          id: `streak-${d.date}`,
          title: d.streak.current === 1 ? "Day 1. Your streak has started." : `Day ${d.streak.current}. Streak kept.`,
          body: d.streak.frozenDates.includes(prevDay(d.date)) ? "A freeze covered the day you missed." : "Today counts. Keep reading as long as you like.",
          href: "/me/profile",
        });
      }
      for (const b of d.newBadges) add.push({ id: `badge-${b.id}`, title: `Badge earned: ${b.title}`, body: b.description, href: "/me/profile" });
      if (add.length) setToasts((t) => [...t, ...add].slice(-3));
    };
    window.addEventListener("folio:heartbeat", onBeat);
    return () => window.removeEventListener("folio:heartbeat", onBeat);
  }, []);

  useEffect(() => {
    if (!toasts.length) return;
    const t = setTimeout(() => setToasts((x) => x.slice(1)), 6000);
    return () => clearTimeout(t);
  }, [toasts]);

  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed bottom-24 left-1/2 z-[70] flex w-[min(360px,calc(100vw-32px))] -translate-x-1/2 flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto rounded-[10px] border border-[#2b2b2b] bg-[#161616] px-4 py-3 shadow-[0_8px_30px_rgba(0,0,0,0.6)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-white">{t.title}</p>
              <p className="mt-0.5 text-[12px] leading-5 text-[#8a8a8a]">{t.body}</p>
            </div>
            <button type="button" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="text-[16px] leading-none text-[#666] hover:text-white" aria-label="Dismiss">
              ×
            </button>
          </div>
          {t.href && (
            <Link href={t.href} className="mt-1.5 inline-block font-mono text-[10.5px] text-[#a9a9a9] underline decoration-[#444] underline-offset-[3px]">
              See your progress
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}

function prevDay(d: string) {
  return new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}
