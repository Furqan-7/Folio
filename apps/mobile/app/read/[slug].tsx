import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Caption, ErrorNote, Loading, T } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { getDownload, offlinePosition, readDownloadedChapter, saveOfflinePosition } from "@/lib/downloads";
import { blockIndexAt, blockRuns, parseChapter, type Block, type ParsedChapter } from "@/lib/html";
import { usePlayer } from "@/lib/player";
import { useReadingSession } from "@/lib/session";
import { readJson, writeJson } from "@/lib/store";
import { color, font } from "@/lib/theme";
import type { BookDetail, ChapterText } from "@/lib/types";

interface BookInfo {
  id: string;
  slug: string;
  title: string;
  chapters: { number: number; title: string }[];
  lastChapter: number | null;
  lastPosition: number | null;
  lastMode: "read" | "listen" | null;
}

const SIZES = [15, 16.5, 18, 20, 22];

async function loadBook(slug: string): Promise<{ info: BookInfo; offline: boolean }> {
  try {
    const d = await api<BookDetail>(`/books/${slug}`);
    const me = d.me?.shelf;
    return {
      offline: false,
      info: { id: d.book.id, slug, title: d.book.title, chapters: d.chapters.map((c) => ({ number: c.number, title: c.title })), lastChapter: me?.lastChapter ?? null, lastPosition: me?.lastPosition ?? null, lastMode: me?.lastMode ?? null },
    };
  } catch (e) {
    const saved = getDownload(slug);
    if (!saved || (e instanceof ApiError && e.status !== 0)) throw e;
    const pos = offlinePosition(slug);
    return {
      offline: true,
      info: { id: saved.bookId, slug, title: saved.title, chapters: saved.chapters.map((c) => ({ number: c.number, title: c.title })), lastChapter: pos?.chapter ?? null, lastPosition: pos?.position ?? null, lastMode: "read" },
    };
  }
}

async function loadChapter(slug: string, number: number): Promise<ParsedChapter> {
  const saved = getDownload(slug)?.chapters.find((c) => c.number === number);
  if (saved) return parseChapter(await readDownloadedChapter(slug, saved));
  const { html } = await api<ChapterText>(`/books/${slug}/chapters/${number}`);
  return parseChapter(html);
}

export default function Reader() {
  const { slug, ch } = useLocalSearchParams<{ slug: string; ch?: string }>();
  const insets = useSafeAreaInsets();
  const player = usePlayer();
  const [info, setInfo] = useState<BookInfo | null>(null);
  const [offline, setOffline] = useState(false);
  const [chapter, setChapter] = useState<number | null>(null);
  const [parsed, setParsed] = useState<ParsedChapter | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [size, setSize] = useState(() => readJson<number>("reader-size", 2));
  const [chrome, setChrome] = useState(true);
  const list = useRef<FlatList<Block>>(null);
  const position = useRef(0);
  const startAt = useRef<number | null>(null);

  useEffect(() => {
    loadBook(slug)
      .then(({ info: i, offline: off }) => {
        setInfo(i);
        setOffline(off);
        const requested = ch ? Number(ch) : null;
        const first = requested ?? i.lastChapter ?? 1;
        startAt.current = !requested && i.lastMode === "read" && i.lastChapter === first ? i.lastPosition : null;
        setChapter(first);
      })
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : "This book couldn't be opened."));
  }, [slug, ch]);

  useEffect(() => {
    if (!chapter) return;
    setParsed(null);
    position.current = startAt.current ?? 0;
    loadChapter(slug, chapter)
      .then(setParsed)
      .catch(() => setError(offline ? "This chapter isn't on your phone. Connect to read it." : "This chapter couldn't be loaded. Try again."));
  }, [slug, chapter, offline]);

  // Jump to where the reader left off once the chapter is on screen.
  useEffect(() => {
    if (!parsed || startAt.current === null) return;
    const index = blockIndexAt(parsed.blocks, startAt.current);
    startAt.current = null;
    if (index > 0) setTimeout(() => list.current?.scrollToIndex({ index, animated: false }), 50);
  }, [parsed]);

  const total = info?.chapters.length ?? 1;
  const percent = useCallback(() => {
    if (!parsed || !chapter) return 0;
    const f = parsed.text.length ? Math.min(1, position.current / parsed.text.length) : 0;
    return Math.round(((chapter - 1 + f) / Math.max(total, 1)) * 1000) / 10;
  }, [parsed, chapter, total]);

  // Save the place every 10 seconds and when leaving; on the phone too, for offline reading.
  const saved = useRef("");
  const save = useCallback(async () => {
    if (!info || !chapter || !parsed) return;
    const key = `${chapter}:${position.current}`;
    if (saved.current === key) return;
    saved.current = key;
    saveOfflinePosition(slug, chapter, position.current);
    await api("/me/progress", { method: "PUT", body: { bookId: info.id, chapter, position: position.current, percent: percent(), mode: "read" } }).catch(() => {
      saved.current = "";
    });
  }, [info, chapter, parsed, slug, percent]);

  useEffect(() => {
    const t = setInterval(() => void save(), 10_000);
    return () => {
      clearInterval(t);
      void save();
    };
  }, [save]);

  const session = useReadingSession({ bookId: info?.id ?? null, mode: "read", active: Boolean(parsed) && !player.playing, position: () => position.current, segment: chapter ? String(chapter) : undefined });

  const onViewable = useRef(({ viewableItems }: { viewableItems: { item: Block }[] }) => {
    const top = viewableItems[0]?.item;
    if (top) position.current = top.start;
  }).current;

  const go = (n: number) => {
    void save();
    startAt.current = null;
    setChapter(n);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const fontSize = SIZES[size] ?? 18;
  const title = info?.chapters.find((c) => c.number === chapter)?.title ?? "";
  const renderItem = useMemo(
    () =>
      ({ item }: { item: Block }) => {
        if (!parsed) return null;
        if (item.kind === "hr") return <View style={{ height: 1, backgroundColor: "#2a2a2a", marginVertical: 18, marginHorizontal: 60 }} />;
        const runs = blockRuns(parsed.text, item);
        const heading = item.kind === "h";
        return (
          <Text
            selectable
            accessibilityRole={heading ? "header" : undefined}
            style={{
              color: heading ? color.white : "#dedede",
              fontFamily: heading ? font.medium : font.regular,
              fontSize: heading ? fontSize * 1.25 : fontSize,
              lineHeight: (heading ? fontSize * 1.25 : fontSize) * 1.6,
              marginBottom: heading ? fontSize : fontSize * 0.8,
              marginTop: heading ? fontSize * 0.6 : 0,
              paddingLeft: item.kind === "quote" || item.kind === "li" ? 18 : 0,
              letterSpacing: heading ? -0.4 : 0,
            }}
          >
            {item.kind === "li" ? "• " : ""}
            {runs.map((r, i) => (
              <Text key={i} style={{ fontStyle: r.italic ? "italic" : "normal", fontFamily: r.bold ? font.semibold : undefined }}>
                {r.text}
              </Text>
            ))}
          </Text>
        );
      },
    [parsed, fontSize],
  );

  if (error) {
    return (
      <View style={{ flex: 1, backgroundColor: color.bg, padding: 24, paddingTop: insets.top + 24, gap: 16 }}>
        <ErrorNote message={error} />
        <Button variant="secondary" label="Back" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      {chrome && (
        <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 16, paddingBottom: 10, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: color.border }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close book" onPress={() => router.back()} hitSlop={12}>
            <T style={{ fontSize: 13 }}>Close</T>
          </Pressable>
          <View style={{ flex: 1 }}>
            <T numberOfLines={1} style={{ fontSize: 13.5, textAlign: "center" }}>
              {info?.title ?? ""}
            </T>
            <Caption style={{ textAlign: "center" }}>
              {chapter ? `CHAPTER ${chapter} OF ${total}` : ""}
              {offline ? " · OFFLINE" : ""}
            </Caption>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Smaller text" onPress={() => { const n = Math.max(0, size - 1); setSize(n); writeJson("reader-size", n); }} hitSlop={8}>
            <T style={{ fontSize: 13 }}>A−</T>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Larger text" onPress={() => { const n = Math.min(SIZES.length - 1, size + 1); setSize(n); writeJson("reader-size", n); }} hitSlop={8}>
            <T style={{ fontSize: 16 }}>A+</T>
          </Pressable>
        </View>
      )}
      {!parsed ? (
        <Loading />
      ) : (
        <FlatList
          ref={list}
          data={parsed.blocks}
          keyExtractor={(b) => String(b.start)}
          renderItem={renderItem}
          extraData={fontSize}
          contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 24, paddingBottom: insets.bottom + 40 }}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 10 }}
          onScrollBeginDrag={() => session.touched()}
          onMomentumScrollEnd={() => session.touched()}
          onScrollToIndexFailed={({ index, averageItemLength }) => list.current?.scrollToOffset({ offset: index * averageItemLength, animated: false })}
          onEndReached={() => {
            position.current = parsed.text.length;
          }}
          ListHeaderComponent={
            <Pressable accessibilityRole="button" accessibilityLabel={chrome ? "Hide controls" : "Show controls"} onPress={() => setChrome((c) => !c)}>
              <Caption style={{ marginBottom: 18 }}>{title.toUpperCase()}</Caption>
            </Pressable>
          }
          ListFooterComponent={
            <View style={{ gap: 12, marginTop: 24 }}>
              {chapter && chapter < total ? <Button label="Next chapter" onPress={() => go(chapter + 1)} /> : <Caption style={{ textAlign: "center" }}>THE END</Caption>}
              {chapter && chapter > 1 ? <Button variant="secondary" label="Previous chapter" onPress={() => go(chapter - 1)} /> : null}
            </View>
          }
        />
      )}
    </View>
  );
}
