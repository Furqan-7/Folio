"use client";

import { DEVICE_VOICE, SKIP_SECONDS, SLEEP_TIMERS, SPEEDS } from "@folio/shared";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { duration as fmtDuration } from "../../lib/library";
import { usePlayer } from "./PlayerProvider";

export interface BarTheme {
  bg: string;
  fg: string;
  muted: string;
  rule: string;
  bar: string;
  panel: string;
}

const SITE: BarTheme = { bg: "#0f0f0f", fg: "#e8e8e8", muted: "#8a8a8a", rule: "#262626", bar: "rgba(20,20,20,0.94)", panel: "#161616" };

const clock = (sec: number) => {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

function Icon({ name }: { name: "play" | "pause" | "back" | "fwd" | "prev" | "next" | "close" }) {
  const common = { width: 18, height: 18, viewBox: "0 0 18 18", fill: "none", "aria-hidden": true } as const;
  switch (name) {
    case "play":
      return (
        <svg {...common}>
          <path d="M6 4.2v9.6L13.6 9z" fill="currentColor" />
        </svg>
      );
    case "pause":
      return (
        <svg {...common}>
          <rect x="5" y="4" width="2.6" height="10" rx=".6" fill="currentColor" />
          <rect x="10.4" y="4" width="2.6" height="10" rx=".6" fill="currentColor" />
        </svg>
      );
    case "back":
    case "fwd":
      return (
        <svg {...common} style={name === "fwd" ? { transform: "scaleX(-1)" } : undefined}>
          <path d="M4.5 9a4.8 4.8 0 1 0 1.6-3.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M4 3.2v2.9h2.9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          <text x="9.3" y="11.2" textAnchor="middle" fontSize="5.2" fill="currentColor" fontFamily="var(--font-sans)" style={name === "fwd" ? { transform: "scaleX(-1)", transformOrigin: "9.3px 9px" } : undefined}>
            15
          </text>
        </svg>
      );
    case "prev":
    case "next":
      return (
        <svg {...common} style={name === "next" ? { transform: "scaleX(-1)" } : undefined}>
          <path d="M5 4v10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M13.5 4.5v9L7 9z" fill="currentColor" />
        </svg>
      );
    case "close":
      return (
        <svg {...common}>
          <path d="m5 5 8 8M13 5l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
  }
}

/** The full player, at the bottom of the reader. */
export function PlayerBar({ theme, onClose, resumeAt }: { theme: BarTheme; onClose?: () => void; resumeAt?: () => number | null }) {
  const p = usePlayer();
  const [menu, setMenu] = useState<"speed" | "sleep" | "voice" | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setMenu(null);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);
  if (!p.session) return null;
  const { session } = p;
  const chapterIndex = session.chapters.findIndex((c) => c.id === session.chapter.id);
  const hasPrev = chapterIndex > 0;
  const hasNext = chapterIndex < session.chapters.length - 1;
  const fraction = p.engine === "audio" ? (p.duration ? p.time / p.duration : 0) : session.sentences.length ? p.index / session.sentences.length : 0;
  const sleepLabel =
    p.sleep?.kind === "chapter" ? "End of chapter" : p.sleep?.kind === "minutes" ? clock((p.sleep.endsAt - Date.now()) / 1000) : "Sleep";
  const voice = p.settings.voiceId === DEVICE_VOICE ? "Device voice" : (p.voices.find((v) => v.id === p.settings.voiceId)?.label ?? "Voice");
  const btn = "flex size-[38px] shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-30";
  const chip = "h-[30px] shrink-0 rounded-full border px-3 text-[11.5px] font-medium";

  return (
    <div ref={box} className="relative" style={{ color: theme.fg, fontFamily: "var(--font-sans)" }}>
      {menu && (
        <div
          role="menu"
          className="absolute bottom-[calc(100%+8px)] right-3 z-10 max-h-[60vh] w-[min(92vw,300px)] overflow-y-auto rounded-[12px] border p-1.5 shadow-2xl sm:right-6"
          style={{ background: theme.panel, borderColor: theme.rule }}
        >
          {menu === "speed" &&
            SPEEDS.map((sp) => (
              <MenuItem key={sp} on={p.settings.speed === sp} onClick={() => (p.setSpeed(sp), setMenu(null))} theme={theme}>
                {sp}×{sp === 1 ? " (normal)" : ""}
              </MenuItem>
            ))}
          {menu === "sleep" && (
            <>
              <MenuItem on={!p.sleep} onClick={() => (p.setSleep("off"), setMenu(null))} theme={theme}>
                Off
              </MenuItem>
              {SLEEP_TIMERS.map((v) => (
                <MenuItem key={v} on={v === "chapter" ? p.sleep?.kind === "chapter" : false} onClick={() => (p.setSleep(v), setMenu(null))} theme={theme}>
                  {v === "chapter" ? "End of this chapter" : `${v} minutes`}
                </MenuItem>
              ))}
            </>
          )}
          {menu === "voice" && (
            <>
              <p className="px-3 pb-1 pt-2 font-mono text-[10px]" style={{ color: theme.muted }}>
                Folio voices for this book
              </p>
              {p.voices.length === 0 && (
                <p className="px-3 py-2 text-[12px]" style={{ color: theme.muted }}>
                  This book has no Folio audio yet. Your device's voice reads it instead.
                </p>
              )}
              {p.voices.map((v) => (
                <MenuItem
                  key={v.id}
                  on={p.settings.voiceId === v.id}
                  disabled={v.locked}
                  onClick={() => (p.setVoice(v.id), setMenu(null))}
                  theme={theme}
                  note={v.locked ? "Premium" : v.chapters < session.chapters.length ? `${v.chapters}/${session.chapters.length} ch.` : undefined}
                >
                  {v.label} · {v.gender}, {v.accent}
                </MenuItem>
              ))}
              <p className="px-3 pb-1 pt-3 font-mono text-[10px]" style={{ color: theme.muted }}>
                This device's voices (free)
              </p>
              {p.deviceVoices.length === 0 ? (
                <MenuItem on={p.settings.voiceId === DEVICE_VOICE} onClick={() => (p.setVoice(DEVICE_VOICE, null), setMenu(null))} theme={theme}>
                  Default device voice
                </MenuItem>
              ) : (
                p.deviceVoices
                  .filter((v) => v.lang.toLowerCase().startsWith((session.book.language ?? "en").slice(0, 2)))
                  .slice(0, 30)
                  .map((v) => (
                    <MenuItem
                      key={v.voiceURI}
                      on={p.settings.voiceId === DEVICE_VOICE && p.settings.deviceVoice === v.voiceURI}
                      onClick={() => (p.setVoice(DEVICE_VOICE, v.voiceURI), setMenu(null))}
                      theme={theme}
                      note={v.lang}
                    >
                      {v.name}
                    </MenuItem>
                  ))
              )}
              <label className="mt-2 flex items-center justify-between gap-3 border-t px-3 py-3 text-[12.5px]" style={{ borderColor: theme.rule }}>
                Play the next chapter automatically
                <input type="checkbox" checked={p.settings.autoplayNext} onChange={(e) => p.setAutoplay(e.target.checked)} className="size-4 accent-current" />
              </label>
            </>
          )}
        </div>
      )}

      <div className="h-[2px] w-full" style={{ background: theme.rule }}>
        <div className="h-full transition-[width] duration-300" style={{ width: `${fraction * 100}%`, background: theme.fg }} />
      </div>
      <div className="mx-auto flex max-w-[1144px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2 sm:px-6">
        <div className="hidden min-w-0 flex-1 sm:block">
          <p className="truncate text-[12.5px] font-medium">{session.chapter.title}</p>
          <p className="truncate font-mono text-[10.5px]" style={{ color: theme.muted }}>
            {p.engine === "audio" ? `${clock(p.time)} / ${clock(p.duration)}` : `Sentence ${p.index + 1} of ${session.sentences.length}`} · {voice}
          </p>
        </div>
        <div className="flex flex-1 items-center justify-center gap-1 sm:flex-none">
          <button type="button" className={btn} onClick={() => p.goToChapter(session.chapter.number - 1)} disabled={!hasPrev} aria-label="Previous chapter">
            <Icon name="prev" />
          </button>
          <button type="button" className={btn} onClick={() => p.skip(-SKIP_SECONDS)} aria-label={`Back ${SKIP_SECONDS} seconds`}>
            <Icon name="back" />
          </button>
          <button
            type="button"
            className="flex size-[46px] items-center justify-center rounded-full"
            style={{ background: theme.fg, color: theme.bg }}
            onClick={() => {
              const at = !p.playing ? resumeAt?.() : null;
              if (at !== null && at !== undefined) p.playFrom(at);
              else p.toggle();
            }}
            aria-label={p.playing ? "Pause" : "Play"}
          >
            {p.loading ? <span className="size-[14px] animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Icon name={p.playing ? "pause" : "play"} />}
          </button>
          <button type="button" className={btn} onClick={() => p.skip(SKIP_SECONDS)} aria-label={`Forward ${SKIP_SECONDS} seconds`}>
            <Icon name="fwd" />
          </button>
          <button type="button" className={btn} onClick={() => p.goToChapter(session.chapter.number + 1)} disabled={!hasNext} aria-label="Next chapter">
            <Icon name="next" />
          </button>
        </div>
        <div className="flex w-full items-center justify-center gap-2 overflow-x-auto pb-1 sm:w-auto sm:flex-1 sm:justify-end sm:pb-0">
          <button type="button" className={chip} style={{ borderColor: theme.rule }} onClick={() => setMenu(menu === "speed" ? null : "speed")} aria-label="Playback speed">
            {p.settings.speed}×
          </button>
          <button type="button" className={chip} style={{ borderColor: theme.rule, color: p.sleep ? theme.fg : theme.muted }} onClick={() => setMenu(menu === "sleep" ? null : "sleep")} aria-label="Sleep timer">
            {sleepLabel}
          </button>
          <button type="button" className={`${chip} max-w-[140px] truncate`} style={{ borderColor: theme.rule }} onClick={() => setMenu(menu === "voice" ? null : "voice")} aria-label="Voice">
            {voice}
          </button>
          {onClose && (
            <button type="button" className={btn} style={{ color: theme.muted }} onClick={onClose} aria-label="Stop listening">
              <Icon name="close" />
            </button>
          )}
        </div>
      </div>
      {p.error && (
        <div role="alert" className="mx-auto flex max-w-[1144px] items-center justify-between gap-3 px-6 pb-2 text-[12px]" style={{ color: theme.muted }}>
          <span>{p.error}</span>
          <button type="button" onClick={p.dismissError} className="underline">
            OK
          </button>
        </div>
      )}
    </div>
  );
}

function MenuItem({
  on,
  onClick,
  children,
  theme,
  note,
  disabled = false,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  theme: BarTheme;
  note?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 rounded-[7px] px-3 py-2 text-left text-[12.5px] hover:bg-black/10 disabled:opacity-50"
      style={{ fontWeight: on ? 600 : 400 }}
    >
      <span className="truncate">{children}</span>
      <span className="flex shrink-0 items-center gap-2 font-mono text-[10px]" style={{ color: theme.muted }}>
        {note}
        {on && <span className="size-[6px] rounded-full" style={{ background: theme.fg }} />}
      </span>
    </button>
  );
}

/** Keeps playing everywhere else on the site. Hidden on the reader, which has the full player. */
export function MiniPlayer() {
  const p = usePlayer();
  const path = usePathname();
  if (!p.session || path.startsWith("/read/")) return null;
  const { session } = p;
  const href = `/read/${session.book.slug}?ch=${session.chapter.number}&at=${session.sentences[p.index]?.start ?? 0}`;
  return (
    <div className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-[560px] rounded-[12px] border border-[#2a2a2a] bg-[#161616]/95 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9)] backdrop-blur">
      <div className="flex items-center gap-2 p-2 pl-4">
        <Link href={href} className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-medium text-white">{session.book.title}</p>
          <p className="truncate font-mono text-[10.5px] text-[#8a8a8a]">
            {session.chapter.title}
            {p.engine === "audio" && p.duration ? ` · ${fmtDuration((p.duration - p.time) / 60)} left` : ""}
          </p>
        </Link>
        <button type="button" className="flex size-[36px] items-center justify-center rounded-full text-[#cfcfcf] hover:bg-[#222]" onClick={() => p.skip(-SKIP_SECONDS)} aria-label={`Back ${SKIP_SECONDS} seconds`}>
          <Icon name="back" />
        </button>
        <button type="button" className="flex size-[40px] items-center justify-center rounded-full bg-[#e8e8e8] text-[#111]" onClick={() => p.toggle()} aria-label={p.playing ? "Pause" : "Play"}>
          <Icon name={p.playing ? "pause" : "play"} />
        </button>
        <button type="button" className="flex size-[36px] items-center justify-center rounded-full text-[#8a8a8a] hover:bg-[#222]" onClick={() => p.stop()} aria-label="Stop listening">
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}

export { SITE as SITE_BAR_THEME };
