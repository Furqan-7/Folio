import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { BookListItem } from "@/components/BookRow";
import { Screen, Section } from "@/components/Screen";
import { Caption, ErrorNote, Field, Heading, Loading, Pill, T } from "@/components/ui";
import type { BookCard, Genre } from "@/lib/types";
import { useApi } from "@/lib/useApi";

export default function Explore() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState<string | null>(null);
  const genres = useApi<{ genres: Genre[] }>("/genres");

  // Search a moment after typing stops.
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const params = new URLSearchParams({ limit: "30", sort: "popular" });
  if (query) params.set("q", query);
  if (genre) params.set("genre", genre);
  const books = useApi<{ books: BookCard[]; total: number }>(`/books?${params}`);

  return (
    <Screen>
      <Section>
        <Heading title="Explore" sub="The public domain, read well." />
        <Field label="Search" placeholder="Title or author" value={q} onChangeText={setQ} autoCapitalize="none" returnKeyType="search" clearButtonMode="while-editing" />
      </Section>
      {genres.data && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
          <Pill label="All" active={!genre} onPress={() => setGenre(null)} />
          {genres.data.genres.map((g) => (
            <Pill key={g.id} label={g.name} active={genre === g.slug} onPress={() => setGenre(genre === g.slug ? null : g.slug)} />
          ))}
        </ScrollView>
      )}
      <Section>
        {books.error ? (
          <ErrorNote message={books.error} />
        ) : !books.data ? (
          <Loading />
        ) : books.data.books.length === 0 ? (
          <T style={{ color: "#8a8a8a" }}>{query ? `Nothing matches “${query}”. Try a shorter word or an author's surname.` : "No books here yet."}</T>
        ) : (
          <View>
            <Caption style={{ marginBottom: 4 }}>{books.data.total} {books.data.total === 1 ? "BOOK" : "BOOKS"}</Caption>
            {books.data.books.map((b) => (
              <BookListItem key={b.id} book={b} />
            ))}
          </View>
        )}
      </Section>
    </Screen>
  );
}
