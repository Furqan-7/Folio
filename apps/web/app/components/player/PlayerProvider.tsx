"use client";

import { AUTO_VOICE, DEVICE_VOICE, SKIP_SECONDS, type AudioSettings, type SentenceTiming } from "@folio/shared";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useReadingSession } from "../../lib/sessions";
import { api } from "../../lib/client";
import { WORDS_PER_MINUTE } from "../../lib/library";
import { chapterSentences, sentenceAt } from "./text";

/*
 * One player for the whole site, so audio keeps going when you leave the reader (the mini-player
 * takes over). Two engines:
 * - "audio": Folio's generated audio for the chapter, with sentence timings for read-along and
 *   lock-screen controls through the Media Session API.
 * - "device": the browser's own voice (Web Speech API), sentence by sentence. Free, works for every
 *   book, used when the book has no generated audio or you pick it.
 * Positions are text offsets, the same ones the reader uses, so you can switch between reading and
 * listening (and between voices) without losing your place.
 */

export interface ChapterRef {
  id: string;
  number: number;
  title: string;
  wordCount: number;
}
export interface BookRef {
  id: string;
  slug: string;
  title: string;
  author: string;
  language?: string;
}
export interface ListenVoice {
  id: string;
  label: string;
  gender: string;
  accent: string;
  tier: "basic" | "premium";
  locked: boolean;
  chapters: number;
  tracks: { chapter: number; audioUrl: string; durationSec: number; timestampsUrl: string | null }[];
}
export type Sleep = { kind: "minutes"; endsAt: number } | { kind: "chapter" } | null;

interface Session {
  book: BookRef;
  chapters: ChapterRef[];
  chapter: ChapterRef;
  text: string;
  sentences: { start: number; end: number }[];
}

interface PlayerState {
  session: Session | null;
  voices: ListenVoice[];
  deviceVoices: SpeechSynthesisVoice[];
  settings: AudioSettings;
  engine: "audio" | "device" | null;
  playing: boolean;
  loading: boolean;
  index: number;
  time: number;
  duration: number;
  sleep: Sleep;
  error: string | null;
}

export interface Player extends PlayerState {
  /** The sentence being read, for read-along highlighting. */
  current: { chapterId: string; start: number; end: number } | null;
  start(opts: { book: BookRef; chapters: ChapterRef[]; chapter: ChapterRef; html: string; at: number; play?: boolean }): Promise<void>;
  play(): void;
  pause(): void;
  toggle(): void;
  skip(seconds: number): void;
  playFrom(offset: number): void;
  goToChapter(number: number): Promise<void>;
  setSpeed(speed: number): void;
  setVoice(voiceId: string, deviceVoice?: string | null): void;
  setAutoplay(on: boolean): void;
  setSleep(sleep: "off" | number | "chapter"): void;
  stop(): void;
  dismissError(): void;
}

const DEFAULT_SETTINGS: AudioSettings = { voiceId: AUTO_VOICE, deviceVoice: null, speed: 1, autoplayNext: true };
const Ctx = createContext<Player | null>(null);

export function usePlayer(): Player {
  const p = useContext(Ctx);
  if (!p) throw new Error("usePlayer outside PlayerProvider");
  return p;
}

/** Characters spoken in a number of seconds at a speed, for skipping with the device voice. */
const charsFor = (seconds: number, speed: number) => Math.round(((seconds * WORDS_PER_MINUTE * speed) / 60) * 5.7);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [s, setState] = useState<PlayerState>({
    session: null,
    voices: [],
    deviceVoices: [],
    settings: DEFAULT_SETTINGS,
    engine: null,
    playing: false,
    loading: false,
    index: 0,
    time: 0,
    duration: 0,
    sleep: null,
    error: null,
  });
  // The engines run outside React's render cycle; they read the latest state from here.
  // `set` updates it synchronously (React runs state updaters later, during render).
  const ref = useRef(s);
  const set = useCallback((patch: Partial<PlayerState> | ((p: PlayerState) => Partial<PlayerState>)) => {
    const next = { ...ref.current, ...(typeof patch === "function" ? patch(ref.current) : patch) };
    ref.current = next;
    setState(next);
  }, []);

  const audio = useRef<HTMLAudioElement | null>(null);
  // Lets browser tests look at the player in development.
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") (window as unknown as Record<string, unknown>).__folioPlayer = { ref, audio };
  const timings = useRef<SentenceTiming[]>([]);
  const speakToken = useRef(0);
  const settingsLoaded = useRef(false);
  const voicesFor = useRef<{ slug: string; voices: ListenVoice[] } | null>(null);

  // ─── Device voices ────────────────────────────────────────────────────
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const load = () => set({ deviceVoices: window.speechSynthesis.getVoices() });
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, [set]);

  // ─── Progress ─────────────────────────────────────────────────────────
  const saveProgress = useCallback((keepalive = false) => {
    const { session, index } = ref.current;
    if (!session) return;
    const sentence = session.sentences[index];
    const position = sentence?.start ?? 0;
    const before = session.chapters.filter((c) => c.number < session.chapter.number).reduce((n, c) => n + c.wordCount, 0);
    const total = Math.max(1, session.chapters.reduce((n, c) => n + c.wordCount, 0));
    const fraction = session.text.length ? position / session.text.length : 0;
    const percent = Math.min(100, Math.round(((before + fraction * session.chapter.wordCount) / total) * 1000) / 10);
    fetch("/api/me/progress", {
      method: "PUT",
      credentials: "same-origin",
      keepalive,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ bookId: session.book.id, chapter: session.chapter.number, position, percent, mode: "listen" }),
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!s.playing) return;
    const t = setInterval(() => saveProgress(), 10_000);
    const hide = () => document.visibilityState === "hidden" && saveProgress(true);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [s.playing, saveProgress]);

  // Listening time for the streak and stats, counted while audio actually plays.
  useReadingSession({ bookId: s.session?.book.id ?? "", mode: "listen", active: !!s.session && s.playing });

  // ─── Settings ─────────────────────────────────────────────────────────
  const saveSettings = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const updateSettings = useCallback(
    (patch: Partial<AudioSettings>) => {
      set((p) => ({ settings: { ...p.settings, ...patch } }));
      clearTimeout(saveSettings.current);
      saveSettings.current = setTimeout(() => {
        api("/me/preferences/audio", { method: "PUT", body: ref.current.settings });
      }, 800);
    },
    [set],
  );

  // ─── Which engine and track ───────────────────────────────────────────
  const trackFor = useCallback((session: Session, voices: ListenVoice[], voiceId: string) => {
    if (voiceId === DEVICE_VOICE) return null;
    const v = voices.find((x) => x.id === voiceId && !x.locked);
    return v?.tracks.find((t) => t.chapter === session.chapter.number) ?? null;
  }, []);

  const stopEngines = useCallback(() => {
    speakToken.current++;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    audio.current?.pause();
  }, []);

  // ─── Device engine ────────────────────────────────────────────────────
  const speakFrom = useCallback(
    (index: number) => {
      const synth = window.speechSynthesis;
      const token = ++speakToken.current;
      synth.cancel();
      const speakOne = (i: number) => {
        const { session, settings, deviceVoices } = ref.current;
        if (!session || token !== speakToken.current) return;
        if (i >= session.sentences.length) {
          onChapterEnd();
          return;
        }
        set({ index: i });
        const sentence = session.sentences[i]!;
        const u = new SpeechSynthesisUtterance(session.text.slice(sentence.start, sentence.end));
        u.rate = settings.speed;
        u.lang = session.book.language ?? "en";
        const voice = deviceVoices.find((v) => v.voiceURI === settings.deviceVoice) ?? deviceVoices.find((v) => v.lang.startsWith(u.lang.slice(0, 2)) && v.default);
        if (voice) u.voice = voice;
        u.onend = () => token === speakToken.current && speakOne(i + 1);
        u.onerror = (e) => {
          if (token !== speakToken.current || e.error === "interrupted" || e.error === "canceled") return;
          set({ playing: false, error: "Your browser's voice stopped. Press play to carry on, or pick a Folio voice." });
        };
        synth.speak(u);
      };
      speakOne(index);
    },
    // onChapterEnd is defined below and read through a ref-free closure at call time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [set],
  );

  // ─── Audio engine ─────────────────────────────────────────────────────
  const getAudio = useCallback(() => {
    if (audio.current) return audio.current;
    const el = new Audio();
    el.preload = "auto";
    el.addEventListener("timeupdate", () => {
      const list = timings.current;
      const t = el.currentTime;
      let lo = 0;
      let hi = list.length - 1;
      let k = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (list[mid]!.t <= t + 0.05) {
          k = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      const session = ref.current.session;
      const timing = list[k];
      const index = session && timing ? sentenceAt(session.sentences, timing.s) : ref.current.index;
      if (index !== ref.current.index || Math.abs(t - ref.current.time) > 0.5) set({ index, time: t, duration: el.duration || ref.current.duration });
      if ("mediaSession" in navigator && el.duration) {
        try {
          navigator.mediaSession.setPositionState({ duration: el.duration, position: Math.min(t, el.duration), playbackRate: el.playbackRate });
        } catch {}
      }
    });
    el.addEventListener("ended", () => onChapterEnd());
    el.addEventListener("waiting", () => set({ loading: true }));
    el.addEventListener("playing", () => set({ loading: false, playing: true }));
    el.addEventListener("pause", () => set({ playing: false }));
    el.addEventListener("error", () => set({ playing: false, loading: false, error: "The audio didn't load. Check your connection and press play again." }));
    audio.current = el;
    return el;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set]);

  const playAudioFrom = useCallback(
    async (track: ListenVoice["tracks"][number], offset: number, autoplay: boolean) => {
      const el = getAudio();
      set({ loading: true, engine: "audio", duration: track.durationSec });
      if (track.timestampsUrl) {
        try {
          timings.current = (await (await fetch(track.timestampsUrl)).json()) as SentenceTiming[];
        } catch {
          timings.current = [];
        }
      } else timings.current = [];
      const target = timings.current.find((x) => x.e > offset) ?? timings.current[0];
      if (el.src !== track.audioUrl) el.src = track.audioUrl;
      el.playbackRate = ref.current.settings.speed;
      const seek = () => {
        el.currentTime = target && offset > 0 ? target.t : 0;
      };
      if (el.readyState >= 1) seek();
      else el.addEventListener("loadedmetadata", seek, { once: true });
      if (autoplay) {
        await el.play().catch(() => set({ playing: false, loading: false, error: "Press play to start listening." }));
      } else set({ loading: false });
    },
    [getAudio, set],
  );

  /** Starts the right engine at a text offset in the current chapter. */
  const runAt = useCallback(
    (offset: number, autoplay: boolean) => {
      const { session, voices, settings } = ref.current;
      if (!session) return;
      stopEngines();
      const index = sentenceAt(session.sentences, offset);
      set({ index, error: null });
      const track = trackFor(session, voices, settings.voiceId);
      if (track) {
        void playAudioFrom(track, offset, autoplay);
        return;
      }
      if (!("speechSynthesis" in window)) {
        set({ engine: null, playing: false, error: "This browser can't read aloud. Try Chrome, Edge or Safari, or a book with Folio audio." });
        return;
      }
      set({ engine: "device", duration: 0, time: 0, playing: autoplay, loading: false });
      if (autoplay) speakFrom(index);
    },
    [playAudioFrom, set, speakFrom, stopEngines, trackFor],
  );

  // ─── Chapters ─────────────────────────────────────────────────────────
  const loadChapter = useCallback(
    async (number: number, play: boolean) => {
      const { session } = ref.current;
      if (!session) return;
      const ch = session.chapters.find((c) => c.number === number);
      if (!ch) return;
      saveProgress();
      stopEngines();
      set({ loading: true, playing: false });
      const res = await api<{ chapter: ChapterRef; html: string }>(`/books/${session.book.slug}/chapters/${number}`, { method: "GET" });
      if (!res.ok) {
        set({ loading: false, error: res.error });
        return;
      }
      const { text, sentences } = chapterSentences(res.data.html);
      set({ session: { ...session, chapter: ch, text, sentences }, index: 0, time: 0, loading: false });
      runAt(0, play);
      saveProgress();
    },
    [runAt, saveProgress, set, stopEngines],
  );

  function onChapterEnd() {
    const { session, sleep, settings } = ref.current;
    if (!session) return;
    const next = session.chapters.find((c) => c.number === session.chapter.number + 1);
    if (sleep?.kind === "chapter") {
      set({ sleep: null, playing: false });
      if (next) void loadChapter(next.number, false);
      return;
    }
    if (next) {
      void loadChapter(next.number, settings.autoplayNext);
      return;
    }
    set({ playing: false, index: session.sentences.length - 1 });
    saveProgress();
  }

  // ─── Sleep timer ──────────────────────────────────────────────────────
  useEffect(() => {
    if (s.sleep?.kind !== "minutes") return;
    const t = setInterval(() => {
      const sl = ref.current.sleep;
      if (sl?.kind === "minutes" && Date.now() >= sl.endsAt) {
        stopEngines();
        set({ playing: false, sleep: null });
        saveProgress();
      } else set({}); // re-render the countdown
    }, 1000);
    return () => clearInterval(t);
  }, [s.sleep, set, stopEngines, saveProgress]);

  // ─── Public API ───────────────────────────────────────────────────────
  const start: Player["start"] = useCallback(
    async ({ book, chapters, chapter, html, at, play = true }) => {
      stopEngines();
      const { text, sentences } = chapterSentences(html);
      set({ session: { book, chapters, chapter, text, sentences }, loading: true, error: null, playing: false });
      if (!settingsLoaded.current) {
        settingsLoaded.current = true;
        const prefs = await api<{ audio: AudioSettings }>("/me/preferences", { method: "GET" });
        if (prefs.ok) set({ settings: prefs.data.audio });
      }
      if (voicesFor.current?.slug !== book.slug) {
        const listen = await api<{ voices: ListenVoice[] }>(`/books/${book.slug}/listen`, { method: "GET" });
        voicesFor.current = { slug: book.slug, voices: listen.ok ? listen.data.voices : [] };
      }
      const voices = voicesFor.current.voices;
      // Use your voice if this book has it; otherwise the book's first voice you can play; otherwise the device.
      const wanted = ref.current.settings.voiceId;
      const usable = voices.filter((v) => !v.locked && v.tracks.length);
      const voiceId = wanted === DEVICE_VOICE || usable.some((v) => v.id === wanted) ? wanted : (usable[0]?.id ?? DEVICE_VOICE);
      set((p) => ({ voices, loading: false, settings: { ...p.settings, voiceId } }));
      runAt(at, play);
    },
    [runAt, set, stopEngines],
  );

  const play = useCallback(() => {
    const { session, engine, index } = ref.current;
    if (!session) return;
    if (engine === "audio" && audio.current?.src) {
      audio.current.playbackRate = ref.current.settings.speed;
      void audio.current.play().catch(() => set({ error: "Press play to start listening." }));
      return;
    }
    runAt(session.sentences[index]?.start ?? 0, true);
  }, [runAt, set]);

  const pause = useCallback(() => {
    stopEngines();
    set({ playing: false });
    saveProgress();
  }, [saveProgress, set, stopEngines]);

  const skip = useCallback(
    (seconds: number) => {
      const { session, engine, index, settings, playing } = ref.current;
      if (!session) return;
      if (engine === "audio" && audio.current) {
        audio.current.currentTime = Math.max(0, Math.min(audio.current.duration || 0, audio.current.currentTime + seconds));
        return;
      }
      const from = session.sentences[index]?.start ?? 0;
      const target = Math.max(0, Math.min(session.text.length - 1, from + Math.sign(seconds) * charsFor(Math.abs(seconds), settings.speed)));
      runAt(target, playing);
    },
    [runAt],
  );

  const player: Player = useMemo(() => {
    const sentence = s.session?.sentences[s.index];
    return {
      ...s,
      current: s.session && sentence && (s.playing || s.loading) ? { chapterId: s.session.chapter.id, ...sentence } : null,
      start,
      play,
      pause,
      toggle: () => (ref.current.playing ? pause() : play()),
      skip,
      playFrom: (offset) => runAt(offset, true),
      goToChapter: (n) => loadChapter(n, true),
      setSpeed: (speed) => {
        updateSettings({ speed });
        if (audio.current) audio.current.playbackRate = speed;
        const { engine, playing, session, index } = ref.current;
        if (engine === "device" && playing && session) speakFrom(index);
      },
      setVoice: (voiceId, deviceVoice) => {
        updateSettings({ voiceId, ...(deviceVoice !== undefined ? { deviceVoice } : {}) });
        const { session, index, playing } = ref.current;
        if (session) runAt(session.sentences[index]?.start ?? 0, playing);
      },
      setAutoplay: (on) => updateSettings({ autoplayNext: on }),
      setSleep: (v) => set({ sleep: v === "off" ? null : v === "chapter" ? { kind: "chapter" } : { kind: "minutes", endsAt: Date.now() + v * 60_000 } }),
      stop: () => {
        saveProgress();
        stopEngines();
        if (audio.current) audio.current.removeAttribute("src");
        set({ session: null, playing: false, engine: null, sleep: null });
      },
      dismissError: () => set({ error: null }),
    };
  }, [s, start, play, pause, skip, runAt, loadChapter, updateSettings, speakFrom, set, saveProgress, stopEngines]);

  // ─── Lock screen and media keys ───────────────────────────────────────
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !s.session) return;
    const ms = navigator.mediaSession;
    ms.metadata = new MediaMetadata({ title: s.session.chapter.title, artist: s.session.book.author, album: s.session.book.title });
    ms.playbackState = s.playing ? "playing" : "paused";
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => player.play()],
      ["pause", () => player.pause()],
      ["seekbackward", () => player.skip(-SKIP_SECONDS)],
      ["seekforward", () => player.skip(SKIP_SECONDS)],
      ["previoustrack", () => s.session && player.goToChapter(s.session.chapter.number - 1)],
      ["nexttrack", () => s.session && player.goToChapter(s.session.chapter.number + 1)],
    ];
    for (const [action, fn] of handlers) {
      try {
        ms.setActionHandler(action, fn);
      } catch {}
    }
  }, [s.session, s.playing, player]);

  return <Ctx.Provider value={player}>{children}</Ctx.Provider>;
}
