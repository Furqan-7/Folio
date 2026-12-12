"use client";
import { HEARTBEAT_SECONDS, IDLE_AFTER_SECONDS, type StreakView } from "@folio/shared";
import { useEffect, useRef } from "react";

/**
 * Counts active reading or listening time and sends it to the API as heartbeats, which drive the
 * streak, the heatmap and stats. Heartbeats that fail while offline are kept on the device and sent
 * later with the time they happened.
 */

export interface HeartbeatReply {
  date: string;
  minutesToday: number;
  dailyGoalMinutes: number | null;
  streak: StreakView;
  newBadges: { id: string; title: string; description: string }[];
}

/** Faster than anyone reads (about 500 words a minute), so jumping ahead doesn't count as reading. */
const MAX_CHARS_PER_SECOND = 50;
const QUEUE_KEY = "folio:heartbeats";

interface Beat {
  sessionId: string;
  bookId: string;
  mode: "read" | "listen";
  seconds: number;
  chars: number;
  at: string;
}

function queued(): Beat[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]") as Beat[];
  } catch {
    return [];
  }
}

function keep(beats: Beat[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(beats.slice(-500)));
  } catch {
    // Storage full or blocked: the time is lost, nothing else breaks.
  }
}

async function post(b: Beat, keepalive = false): Promise<HeartbeatReply | "offline" | "rejected"> {
  try {
    const res = await fetch("/api/me/sessions/heartbeat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(b),
      credentials: "same-origin",
      keepalive,
    });
    if (res.ok) return (await res.json()) as HeartbeatReply;
    // 4xx: signed out, book gone, bad data. Retrying won't help.
    return res.status >= 500 || res.status === 429 ? "offline" : "rejected";
  } catch {
    return "offline";
  }
}

let flushing = false;
/** Sends heartbeats saved while offline, oldest first. */
export async function flushQueued() {
  if (flushing) return;
  flushing = true;
  try {
    let q = queued();
    while (q.length) {
      const r = await post(q[0]!);
      if (r === "offline") break;
      q = q.slice(1);
      keep(q);
    }
  } finally {
    flushing = false;
  }
}

async function send(b: Beat, keepalive = false) {
  const r = await post(b, keepalive);
  if (r === "offline") keep([...queued(), b]);
  else if (r !== "rejected") {
    window.dispatchEvent(new CustomEvent<HeartbeatReply>("folio:heartbeat", { detail: r }));
    if (queued().length) void flushQueued();
  }
}

/**
 * Tracks one book in one mode while `active`. For reading, time only counts while the page is
 * visible and the reader has scrolled, tapped or typed in the last two minutes. `charsRead` returns
 * how far into the text the reader is, so newly read characters can be counted as pages.
 */
export function useReadingSession(opts: { bookId: string; mode: "read" | "listen"; active: boolean; position?: () => number; segment?: string }) {
  const { bookId, mode, active, segment } = opts;
  const position = useRef(opts.position);
  position.current = opts.position;

  useEffect(() => {
    if (!active) return;
    const sessionId = crypto.randomUUID();
    let seconds = 0;
    let furthest = position.current?.() ?? 0;
    let lastInput = Date.now();
    const onInput = () => {
      lastInput = Date.now();
    };
    const take = (): Beat | null => {
      if (seconds < 1) return null;
      let chars = 0;
      if (mode === "read" && position.current) {
        const now = position.current();
        if (now > furthest) {
          chars = Math.min(now - furthest, Math.round(seconds * MAX_CHARS_PER_SECOND));
          furthest = now;
        }
      }
      const b = { sessionId, bookId, mode, seconds: Math.round(seconds), chars, at: new Date().toISOString() };
      seconds = 0;
      return b;
    };
    const tick = setInterval(() => {
      const visible = document.visibilityState === "visible";
      const engaged = mode === "listen" || (visible && Date.now() - lastInput < IDLE_AFTER_SECONDS * 1000);
      if (engaged) seconds += 1;
      if (seconds >= HEARTBEAT_SECONDS) {
        const b = take();
        if (b) void send(b);
      }
    }, 1000);
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      const b = take();
      if (b) void send(b, true);
    };
    const events = ["scroll", "pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, onInput, { passive: true }));
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", flushQueued);
    void flushQueued();
    return () => {
      clearInterval(tick);
      events.forEach((e) => window.removeEventListener(e, onInput));
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", flushQueued);
      const b = take();
      if (b) void send(b, true);
    };
    // A new segment (chapter) starts a new session, so positions compare within one chapter.
  }, [bookId, mode, active, segment]);
}
