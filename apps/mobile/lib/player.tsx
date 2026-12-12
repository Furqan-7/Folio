import { splitSentences } from "@folio/shared";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import * as Speech from "expo-speech";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "./api";
import { fileUrl } from "./config";
import { downloadedAudioUri, getDownload, readDownloadedChapter } from "./downloads";
import { parseChapter } from "./html";
import { useReadingSession } from "./session";
import type { ChapterText, ListenVoice } from "./types";

/**
 * One player for the whole app. Narrated chapters play with expo-audio, in the background and on the
 * lock screen. Books without narration use the phone's own voice (expo-speech), a sentence at a time.
 */

export interface NowPlaying {
  bookId: string;
  slug: string;
  title: string;
  author: string;
  chapterCount: number;
  chapter: number;
  chapterTitle: string;
  voice: { id: string; label: string } | "device";
}

interface PlayerValue {
  now: NowPlaying | null;
  playing: boolean;
  position: number;
  duration: number;
  error: string | null;
  start(next: Omit<NowPlaying, "chapterTitle"> & { tracks?: ListenVoice["tracks"]; at?: number }): Promise<void>;
  toggle(): void;
  seekBy(seconds: number): void;
  goTo(chapter: number): Promise<void>;
  stop(): void;
}

const PlayerContext = createContext<PlayerValue | null>(null);

async function chapterText(slug: string, number: number): Promise<{ title: string; text: string }> {
  const saved = getDownload(slug);
  const ch = saved?.chapters.find((c) => c.number === number);
  if (saved && ch) return { title: ch.title, text: parseChapter(await readDownloadedChapter(slug, ch)).text };
  const { chapter, html } = await api<ChapterText>(`/books/${slug}/chapters/${number}`);
  return { title: chapter.title, text: parseChapter(html).text };
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState<NowPlaying | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const audio = useRef<AudioPlayer | null>(null);
  const tracks = useRef<ListenVoice["tracks"]>([]);
  const speech = useRef({ sentences: [] as string[], index: 0, token: 0 });
  const nowRef = useRef(now);
  nowRef.current = now;

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" });
    return () => {
      audio.current?.remove();
      void Speech.stop();
    };
  }, []);

  // Save where the listener is, as seconds into the chapter, every 15 seconds and on pause.
  const lastSaved = useRef(0);
  const save = useCallback(async (pos: number) => {
    const n = nowRef.current;
    if (!n) return;
    lastSaved.current = Date.now();
    const percent = Math.min(100, ((n.chapter - 1 + (duration ? pos / duration : 0)) / Math.max(n.chapterCount, 1)) * 100);
    await api("/me/progress", { method: "PUT", body: { bookId: n.bookId, chapter: n.chapter, position: Math.round(pos), percent: Math.round(percent * 10) / 10, mode: "listen" } }).catch(() => undefined);
  }, [duration]);

  useReadingSession({ bookId: now?.bookId ?? null, mode: "listen", active: playing, segment: now ? `${now.slug}:${now.chapter}` : undefined });

  const speakFrom = useCallback((index: number) => {
    const s = speech.current;
    const token = ++s.token;
    s.index = index;
    const next = () => {
      if (token !== s.token) return;
      if (s.index >= s.sentences.length) {
        void advance();
        return;
      }
      setPosition(s.index);
      Speech.speak(s.sentences[s.index]!, {
        onDone: () => {
          s.index += 1;
          next();
        },
        onError: () => {
          setError("The phone's voice stopped. Try again.");
          setPlaying(false);
        },
      });
    };
    next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async (n: NowPlaying, at = 0, autoplay = true) => {
    setError(null);
    setPosition(0);
    Speech.stop();
    speech.current.token += 1;
    if (n.voice === "device") {
      audio.current?.pause();
      const { title, text } = await chapterText(n.slug, n.chapter);
      speech.current.sentences = splitSentences(text, 400).map((s) => text.slice(s.start, s.end).trim()).filter(Boolean);
      setDuration(speech.current.sentences.length);
      setNow({ ...n, chapterTitle: title });
      if (autoplay) {
        setPlaying(true);
        speakFrom(Math.min(at, Math.max(0, speech.current.sentences.length - 1)));
      }
      return;
    }
    const track = tracks.current.find((t) => t.chapter === n.chapter);
    const saved = getDownload(n.slug)?.chapters.find((c) => c.number === n.chapter);
    const uri = (saved && downloadedAudioUri(n.slug, saved)) ?? fileUrl(track?.audioUrl);
    if (!uri) {
      setError("This chapter isn't narrated in this voice yet.");
      setPlaying(false);
      return;
    }
    if (!audio.current) {
      audio.current = createAudioPlayer(null, { updateInterval: 500 });
      audio.current.addListener("playbackStatusUpdate", (st) => {
        setPosition(st.currentTime);
        if (st.duration) setDuration(st.duration);
        setPlaying(st.playing);
        if (st.didJustFinish) void advance();
      });
    }
    audio.current.replace({ uri });
    setDuration(track?.durationSec ?? saved?.durationSec ?? 0);
    const chapterTitle = saved?.title ?? `Chapter ${n.chapter}`;
    setNow({ ...n, chapterTitle });
    audio.current.setActiveForLockScreen(true, { title: `${n.title} · ${chapterTitle}`, artist: n.author, albumTitle: "Folio" });
    if (at > 0) await audio.current.seekTo(at);
    if (autoplay) audio.current.play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speakFrom]);

  const advance = useCallback(async () => {
    const n = nowRef.current;
    if (!n) return;
    if (n.chapter >= n.chapterCount) {
      setPlaying(false);
      return;
    }
    await save(0);
    await load({ ...n, chapter: n.chapter + 1 }).catch(() => setError("The next chapter couldn't be loaded."));
  }, [load, save]);

  useEffect(() => {
    if (playing && Date.now() - lastSaved.current > 15_000 && now?.voice !== "device") void save(position);
  }, [playing, position, now, save]);

  const value = useMemo<PlayerValue>(
    () => ({
      now,
      playing,
      position,
      duration,
      error,
      async start(next) {
        tracks.current = next.tracks ?? [];
        const { tracks: _t, at, ...rest } = next;
        await load({ ...rest, chapterTitle: "" }, at ?? 0).catch(() => setError("This chapter couldn't be loaded. Check your connection."));
      },
      toggle() {
        if (!now) return;
        if (now.voice === "device") {
          if (playing) {
            speech.current.token += 1;
            Speech.stop();
            setPlaying(false);
          } else {
            setPlaying(true);
            speakFrom(speech.current.index);
          }
          return;
        }
        if (!audio.current) return;
        if (playing) {
          audio.current.pause();
          void save(position);
        } else audio.current.play();
      },
      seekBy(seconds) {
        if (!now) return;
        if (now.voice === "device") {
          const step = seconds > 0 ? 1 : -1;
          speech.current.token += 1;
          Speech.stop();
          speakFrom(Math.max(0, Math.min(speech.current.sentences.length - 1, speech.current.index + step)));
          setPlaying(true);
          return;
        }
        void audio.current?.seekTo(Math.max(0, Math.min(duration, position + seconds)));
      },
      async goTo(chapter) {
        if (!now) return;
        await save(position);
        await load({ ...now, chapter }).catch(() => setError("That chapter couldn't be loaded."));
      },
      stop() {
        void save(position);
        speech.current.token += 1;
        Speech.stop();
        audio.current?.pause();
        audio.current?.setActiveForLockScreen(false);
        setPlaying(false);
        setNow(null);
      },
    }),
    [now, playing, position, duration, error, load, save, speakFrom],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const v = useContext(PlayerContext);
  if (!v) throw new Error("usePlayer outside PlayerProvider");
  return v;
}
