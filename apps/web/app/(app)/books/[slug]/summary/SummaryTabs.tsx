"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Summaries } from "./page";

type Tab = "short" | "long" | "chapters";
const LABEL: Record<Tab, string> = { short: "1-minute", long: "15-minute", chapters: "Chapter by chapter" };

const minutes = (text: string, wpm: number) => Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / wpm));

export function SummaryTabs({ summaries: s, wordsPerMinute }: { summaries: Summaries; wordsPerMinute: number }) {
  const tabs = (["short", "long", "chapters"] as const).filter((t) => (t === "short" ? s.short : t === "long" ? s.long : s.chapters));
  const [tab, setTab] = useState<Tab>(tabs[0] ?? "short");
  if (!tabs.length) return null;
  const body = tab === "short" ? s.short : tab === "long" ? s.long : s.chapters;

  return (
    <section className="mt-12">
      <div role="tablist" className="flex gap-1 border-b border-[#232323]">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`-mb-px border-b px-3 pb-3 text-[13px] font-medium tracking-[-0.01em] ${tab === t ? "border-white text-white" : "border-transparent text-[#8a8a8a] hover:text-white"}`}
          >
            {LABEL[t]}
          </button>
        ))}
      </div>
      <div className="pt-7">
        {body && "locked" in body ? (
          <div className="rounded-[10px] border border-[#232323] bg-[#141414] p-6">
            <p className="text-[15px] font-medium text-white">{LABEL[tab]} summaries come with Premium.</p>
            <p className="mt-2 text-[13.5px] leading-[22px] text-[#a9a9a9]">
              The free plan includes the 1-minute summary of every book. Premium adds the 15-minute and chapter-by-chapter summaries
              {tab === "chapters" && "count" in body ? ` (${body.count} chapters for this book)` : ""}.
            </p>
            <Link href="/#pricing" className="mt-4 inline-block text-[12.5px] font-medium text-white underline decoration-[#444] underline-offset-[3px]">
              See plans
            </Link>
          </div>
        ) : Array.isArray(body) ? (
          <ol className="space-y-8">
            {body.map((c) => (
              <li key={c.number}>
                <p className="font-mono text-[11px] text-[#666]">
                  Chapter {c.number} · {c.title}
                </p>
                <p className="mt-2 text-[15px] leading-[26px] text-[#d6d6d6]">{c.text}</p>
              </li>
            ))}
          </ol>
        ) : body ? (
          <>
            <div className="mb-6 flex items-center gap-4">
              {body.audioUrl && <AudioButton src={body.audioUrl} seconds={body.audioDurationSec} />}
              <span className="font-mono text-[11px] text-[#666]">{minutes(body.text, wordsPerMinute)} min read</span>
            </div>
            <div className="space-y-5 text-[16px] leading-[28px] text-[#d6d6d6]">
              {body.text.split(/\n\s*\n/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}

function AudioButton({ src, seconds }: { src: string; seconds: number | null }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  useEffect(() => () => audio.current?.pause(), []);
  const fmt = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
  function toggle() {
    if (!audio.current) {
      const a = new Audio(src);
      a.addEventListener("timeupdate", () => setAt(a.currentTime));
      a.addEventListener("ended", () => setPlaying(false));
      a.addEventListener("pause", () => setPlaying(false));
      a.addEventListener("play", () => setPlaying(true));
      audio.current = a;
    }
    if (audio.current.paused) void audio.current.play();
    else audio.current.pause();
  }
  return (
    <button type="button" onClick={toggle} className="flex h-[32px] items-center gap-2 rounded-full border border-[#2b2b2b] bg-[#1d1d1d] pl-1 pr-3 text-[12px] font-medium text-[#ededed] hover:bg-[#252525]" aria-label={playing ? "Pause the summary" : "Listen to the summary"}>
      <span className="flex size-[24px] items-center justify-center rounded-full bg-[#e8e8e8] text-[#111]">
        {playing ? (
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
            <rect x="1.5" y="1" width="2.5" height="8" fill="currentColor" />
            <rect x="6" y="1" width="2.5" height="8" fill="currentColor" />
          </svg>
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
            <path d="M2.5 1.2v7.6L8.6 5 2.5 1.2Z" fill="currentColor" />
          </svg>
        )}
      </span>
      {playing || at > 0 ? `${fmt(at)}${seconds ? ` / ${fmt(seconds)}` : ""}` : `Listen${seconds ? ` · ${fmt(seconds)}` : ""}`}
    </button>
  );
}
