import { HEARTBEAT_SECONDS, IDLE_AFTER_SECONDS, type StreakView } from "@folio/shared";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { api, ApiError } from "./api";
import { readJson, writeJson } from "./store";

/**
 * Counts active reading or listening time on the phone and sends it as heartbeats, the same ones the
 * web sends. Time spent offline is kept on the device with the time it happened and sent later.
 */

export interface HeartbeatReply {
  date: string;
  minutesToday: number;
  dailyGoalMinutes: number | null;
  streak: StreakView;
  newBadges: { id: string; title: string; description: string }[];
}

interface Beat {
  sessionId: string;
  bookId: string;
  mode: "read" | "listen";
  seconds: number;
  chars: number;
  at: string;
}

const QUEUE_KEY = "heartbeats";
const MAX_CHARS_PER_SECOND = 50;
const listeners = new Set<(r: HeartbeatReply) => void>();

export function onHeartbeat(fn: (r: HeartbeatReply) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

function uuid() {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

async function send(b: Beat): Promise<"ok" | "offline" | "rejected"> {
  try {
    const reply = await api<HeartbeatReply>("/me/sessions/heartbeat", { body: b });
    listeners.forEach((fn) => fn(reply));
    return "ok";
  } catch (e) {
    if (e instanceof ApiError && e.status > 0 && e.status < 500 && e.status !== 429) return "rejected";
    return "offline";
  }
}

export async function flushQueued() {
  const beats = readJson<Beat[]>(QUEUE_KEY, []);
  if (!beats.length) return;
  const left: Beat[] = [];
  for (const b of beats) {
    if ((await send(b)) === "offline") left.push(b);
  }
  writeJson(QUEUE_KEY, left.slice(-500));
}

export function queuedCount() {
  return readJson<Beat[]>(QUEUE_KEY, []).length;
}

/**
 * Reading counts while the screen is open, the app is in front and the reader touched or scrolled
 * in the last two minutes. Listening counts while audio plays, in the background too.
 */
export function useReadingSession(opts: {
  bookId: string | null;
  mode: "read" | "listen";
  active: boolean;
  position?: () => number;
  segment?: string;
}) {
  const state = useRef({ sessionId: uuid(), seconds: 0, chars: 0, lastInput: Date.now(), lastPos: null as number | null, segment: opts.segment });
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    const s = state.current;
    if (s.segment !== opts.segment) {
      s.segment = opts.segment;
      s.lastPos = null;
    }
  }, [opts.segment]);

  useEffect(() => {
    if (!opts.bookId || !opts.active) return;
    const s = state.current;
    let foreground = AppState.currentState === "active";
    const sub = AppState.addEventListener("change", (next) => {
      foreground = next === "active";
      if (!foreground) void flush();
    });

    async function flush() {
      const o = optsRef.current;
      if (!o.bookId || s.seconds < 1) return;
      const beat: Beat = { sessionId: s.sessionId, bookId: o.bookId, mode: o.mode, seconds: Math.round(s.seconds), chars: Math.round(s.chars), at: new Date().toISOString() };
      s.seconds = 0;
      s.chars = 0;
      if ((await send(beat)) === "offline") writeJson(QUEUE_KEY, [...readJson<Beat[]>(QUEUE_KEY, []), beat].slice(-500));
    }

    const tick = setInterval(() => {
      const o = optsRef.current;
      const counting = o.mode === "listen" ? true : foreground && Date.now() - s.lastInput < IDLE_AFTER_SECONDS * 1000;
      if (counting) {
        s.seconds += 1;
        if (o.mode === "read" && o.position) {
          const pos = o.position();
          if (s.lastPos !== null && pos > s.lastPos) s.chars += Math.min(pos - s.lastPos, MAX_CHARS_PER_SECOND);
          s.lastPos = pos;
        }
      }
      if (s.seconds >= HEARTBEAT_SECONDS) void flush();
    }, 1000);

    return () => {
      clearInterval(tick);
      sub.remove();
      void flush();
    };
  }, [opts.bookId, opts.active, opts.mode]);

  return {
    /** Call on scroll or touch, so reading time doesn't count once the phone is put down. */
    touched() {
      state.current.lastInput = Date.now();
    },
  };
}
