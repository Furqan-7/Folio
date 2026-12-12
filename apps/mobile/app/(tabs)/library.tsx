import { useFocusEffect, router } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { BookListItem } from "@/components/BookRow";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, Card, ErrorNote, Heading, Loading, Pill, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { formatBytes, listDownloads, removeDownload, type DownloadManifest } from "@/lib/downloads";
import { color, font } from "@/lib/theme";
import type { Shelf, ShelfCard } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const SHELVES: { id: Shelf; label: string }[] = [
  { id: "reading", label: "Reading" },
  { id: "want", label: "Want to read" },
  { id: "finished", label: "Finished" },
  { id: "abandoned", label: "Stopped" },
];

export default function Library() {
  const { user } = useAuth();
  const [shelf, setShelf] = useState<Shelf>("reading");
  const mine = useApi<{ books: ShelfCard[]; counts: Record<Shelf, number> }>(user ? "/me/books" : null);
  const [downloads, setDownloads] = useState<DownloadManifest[]>([]);

  useFocusEffect(
    useCallback(() => {
      setDownloads(listDownloads());
      void mine.refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  function remove(d: DownloadManifest) {
    Alert.alert("Remove download?", `${d.title} will need a connection to open again.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          removeDownload(d.slug);
          setDownloads(listDownloads());
        },
      },
    ]);
  }

  const list = mine.data?.books.filter((b) => b.shelf === shelf) ?? [];

  return (
    <Screen onRefresh={() => void mine.refresh()} refreshing={mine.loading}>
      <Section>
        <Heading title="Your library" sub="Shelves and downloads." />
      </Section>

      <Section>
        <T style={{ fontFamily: font.medium, fontSize: 16 }}>On this phone</T>
        {downloads.length === 0 ? (
          <T style={{ color: color.muted, fontSize: 13.5 }}>Download a book from its page to read it without a connection.</T>
        ) : (
          downloads.map((d) => (
            <Card key={d.slug} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
              <Pressable accessibilityRole="link" style={{ flex: 1, gap: 2 }} onPress={() => router.push(`/read/${d.slug}`)}>
                <T numberOfLines={1} style={{ fontFamily: font.medium }}>
                  {d.title}
                </T>
                <Caption>
                  {d.author} · {formatBytes(d.bytes)}
                  {d.voiceId ? " · with audio" : ""}
                </Caption>
              </Pressable>
              <Button variant="text" label="Remove" onPress={() => remove(d)} />
            </Card>
          ))
        )}
        {user?.plan === "free" && <Caption>Free keeps 3 books on a device at a time.</Caption>}
      </Section>

      {user && (
        <Section>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {SHELVES.map((s) => (
              <Pill key={s.id} label={`${s.label}${mine.data ? ` ${mine.data.counts[s.id]}` : ""}`} active={shelf === s.id} onPress={() => setShelf(s.id)} />
            ))}
          </View>
          {mine.error ? (
            <ErrorNote message={mine.error} />
          ) : !mine.data ? (
            <Loading />
          ) : list.length === 0 ? (
            <T style={{ color: color.muted, fontSize: 13.5 }}>Nothing on this shelf yet.</T>
          ) : (
            <View>
              {list.map((b) => (
                <BookListItem key={b.id} book={b} note={b.shelf === "reading" ? `${Math.round(b.progressPercent)}% · ${b.lastMode === "listen" ? "listening" : "reading"}` : undefined} />
              ))}
            </View>
          )}
        </Section>
      )}
    </Screen>
  );
}
