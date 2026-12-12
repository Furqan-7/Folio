import { router } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import { formatReadingTime } from "@folio/shared";
import type { BookCard } from "@/lib/types";
import { color } from "@/lib/theme";
import { Caption, Cover, T } from "./ui";

/** A horizontal shelf of covers. */
export function BookShelf({ books, progress }: { books: BookCard[]; progress?: Record<string, number> }) {
  return (
    <FlatList
      horizontal
      data={books}
      keyExtractor={(b) => b.id}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 14, paddingHorizontal: 20 }}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="link" accessibilityLabel={`${item.title} by ${item.author}`} onPress={() => router.push(`/book/${item.slug}`)} style={{ width: 104, gap: 8 }}>
          <Cover title={item.title} author={item.author} coverUrl={item.coverUrl} width={104} />
          {progress?.[item.id] !== undefined && (
            <View style={{ height: 2, backgroundColor: "#262626", borderRadius: 1 }}>
              <View style={{ height: 2, width: `${Math.min(100, progress[item.id]!)}%`, backgroundColor: color.text, borderRadius: 1 }} />
            </View>
          )}
          <T numberOfLines={2} style={{ fontSize: 12.5, lineHeight: 16 }}>
            {item.title}
          </T>
        </Pressable>
      )}
    />
  );
}

/** A book as a list row, for search results and shelves. */
export function BookListItem({ book, note }: { book: BookCard; note?: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${book.title} by ${book.author}`}
      onPress={() => router.push(`/book/${book.slug}`)}
      style={({ pressed }) => ({ flexDirection: "row", gap: 14, paddingVertical: 10, opacity: pressed ? 0.8 : 1 })}
    >
      <Cover title={book.title} author={book.author} coverUrl={book.coverUrl} width={56} />
      <View style={{ flex: 1, gap: 3, justifyContent: "center" }}>
        <T numberOfLines={2} style={{ fontFamily: "Inter_500Medium" }}>
          {book.title}
        </T>
        <T style={{ color: color.muted, fontSize: 13 }}>{book.author}</T>
        <Caption>{note ?? `${formatReadingTime(book.readingMinutes)}${book.publicationYear ? ` · ${book.publicationYear}` : ""}`}</Caption>
      </View>
    </Pressable>
  );
}
