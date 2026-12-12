import { formatReadingTime } from "@folio/shared";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, Cover, ErrorNote, Heading, Loading, Pill, T } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { downloadBook, getDownload, removeDownload, formatBytes, type DownloadManifest } from "@/lib/downloads";
import { usePlayer } from "@/lib/player";
import { color, font } from "@/lib/theme";
import type { BookDetail, ListenVoice, Shelf } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const SHELF_LABEL: Record<Shelf, string> = { reading: "Reading", want: "Want to read", finished: "Finished", abandoned: "Stopped" };
const SOURCE: Record<BookDetail["book"]["source"], string> = { gutenberg: "Project Gutenberg", standard_ebooks: "Standard Ebooks", submission: "Submitted by its author", admin: "Added by Folio" };

export default function BookScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { user } = useAuth();
  const player = usePlayer();
  const { data, error, loading, refresh, setData } = useApi<BookDetail>(`/books/${slug}`);
  const [saved, setSaved] = useState<DownloadManifest | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => setSaved(getDownload(slug)), [slug]);

  if (error && !data) {
    return (
      <Screen top={false}>
        <Section>
          <ErrorNote message={error} />
          <Button variant="secondary" label="Try again" onPress={() => void refresh()} />
        </Section>
      </Screen>
    );
  }
  if (!data) return <Loading />;
  const { book } = data;
  const shelf = data.me?.shelf?.shelf ?? null;

  async function setShelf(next: Shelf | null) {
    setBusy("shelf");
    setNote(null);
    try {
      if (next) await api(`/me/books/${book.id}`, { method: "PUT", body: { shelf: next } });
      else await api(`/me/books/${book.id}`, { method: "DELETE" });
      setData((d) => d && { ...d, me: { shelf: next ? { ...(d.me?.shelf ?? { progressPercent: 0, lastChapter: null, lastPosition: null, lastMode: "read" }), shelf: next } : null } });
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : "That didn't save.");
    } finally {
      setBusy(null);
    }
  }

  async function listen() {
    setBusy("listen");
    setNote(null);
    try {
      const { voices } = await api<{ voices: ListenVoice[] }>(`/books/${book.slug}/listen`);
      const voice = voices.find((v) => !v.locked && v.tracks.length);
      const me = data!.me?.shelf;
      const chapter = me?.lastChapter ?? 1;
      await player.start({
        bookId: book.id,
        slug: book.slug,
        title: book.title,
        author: book.author.name,
        chapterCount: Math.max(book.chapterCount, data!.chapters.length),
        chapter,
        voice: voice ? { id: voice.id, label: voice.label } : "device",
        tracks: voice?.tracks,
        at: me?.lastMode === "listen" && voice ? (me.lastPosition ?? 0) : 0,
      });
      router.push("/player");
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : "Listening couldn't start.");
    } finally {
      setBusy(null);
    }
  }

  async function download() {
    if (!user) return;
    setBusy("download");
    setNote(null);
    try {
      const m = await downloadBook(user, data!, (done, total) => setProgress(`${done} of ${total}`));
      setSaved(m);
      // Counted for the admin's analytics; never blocks the download.
      api("/me/feature-events", { method: "POST", body: { feature: "download", bookId: data!.book.id } }).catch(() => undefined);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "The download stopped.");
    } finally {
      setBusy(null);
      setProgress(null);
    }
  }

  return (
    <Screen top={false} onRefresh={() => void refresh()} refreshing={loading}>
      <Stack.Screen options={{ title: "" }} />
      <Section>
        <View style={{ flexDirection: "row", gap: 16 }}>
          <Cover title={book.title} author={book.author.name} coverUrl={book.coverUrl} width={120} />
          <View style={{ flex: 1, gap: 6, justifyContent: "flex-end" }}>
            <Heading title={book.title} size={22} />
            <T style={{ color: color.sub }}>{book.author.name}</T>
            <Caption>
              {formatReadingTime(book.readingMinutes)} · {book.chapterCount} chapters{book.publicationYear ? ` · ${book.publicationYear}` : ""}
            </Caption>
            {book.rating !== null && <Caption>{book.rating.toFixed(1)} from {book.ratingCount} {book.ratingCount === 1 ? "rating" : "ratings"}</Caption>}
          </View>
        </View>
      </Section>
      <Section>
        <Button label={data.me?.shelf?.lastChapter ? `Continue reading · chapter ${data.me.shelf.lastChapter}` : "Start reading"} onPress={() => router.push(`/read/${book.slug}`)} />
        <Button variant="secondary" label={book.narratedVoices.length ? "Listen" : "Listen with your phone's voice"} busy={busy === "listen"} onPress={() => void listen()} />
        {saved ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Caption>On this phone · {formatBytes(saved.bytes)}</Caption>
            <Button
              variant="text"
              label="Remove download"
              onPress={() => {
                removeDownload(book.slug);
                setSaved(null);
              }}
            />
          </View>
        ) : (
          <Button variant="secondary" label={progress ? `Downloading ${progress}` : "Download for offline"} busy={busy === "download" && !progress} disabled={busy === "download"} onPress={() => void download()} />
        )}
        <ErrorNote message={note} />
      </Section>
      {user && (
        <Section>
          <Caption>SHELF</Caption>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {(Object.keys(SHELF_LABEL) as Shelf[]).map((s) => (
              <Pill key={s} label={SHELF_LABEL[s]} active={shelf === s} onPress={() => void setShelf(shelf === s ? null : s)} />
            ))}
          </View>
        </Section>
      )}
      {(book.summaryPreview || book.description) && (
        <Section>
          <T style={{ fontFamily: font.medium, fontSize: 16 }}>About this book</T>
          <T style={{ color: color.body }}>{book.summaryPreview ?? book.description}</T>
        </Section>
      )}
      <Section>
        <T style={{ fontFamily: font.medium, fontSize: 16 }}>Chapters</T>
        {data.chapters.map((c) => (
          <Button key={c.id} variant="text" label={`${c.number}. ${c.title}`} style={{ alignItems: "flex-start" }} onPress={() => router.push(`/read/${book.slug}?ch=${c.number}`)} />
        ))}
      </Section>
      <Section>
        <Caption>
          {SOURCE[book.source]} · {book.license}
          {book.translatorName ? ` · Translated by ${book.translatorName}` : ""}
        </Caption>
      </Section>
    </Screen>
  );
}
