import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { BookShelf } from "@/components/BookRow";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, Card, ErrorNote, Heading, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { hoursAndMinutes } from "@/lib/limits";
import { color, font } from "@/lib/theme";
import type { BookCard, Pulse, ShelfCard } from "@/lib/types";
import { useApi } from "@/lib/useApi";

export default function Home() {
  const { user, offline } = useAuth();
  const pulse = useApi<Pulse>(user ? "/me/pulse" : null);
  const cont = useApi<{ books: ShelfCard[] }>(user ? "/me/continue" : null);
  const trending = useApi<{ books: BookCard[] }>("/books/trending?limit=12");
  const refreshing = pulse.loading || cont.loading || trending.loading;
  const refresh = () => {
    void pulse.refresh();
    void cont.refresh();
    void trending.refresh();
  };
  const p = pulse.data;
  const first = user?.name.split(" ")[0] ?? "reader";

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <Section>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Caption>FOLIO</Caption>
          {p && (
            <Pressable accessibilityRole="button" accessibilityLabel={`${p.unread} unread notifications`} onPress={() => router.push("/notifications")} hitSlop={10}>
              <Caption style={{ color: p.unread ? color.white : color.caption }}>{p.unread ? `${p.unread} NEW` : "INBOX"}</Caption>
            </Pressable>
          )}
        </View>
        <Heading title={`Good to see you, ${first}.`} sub="What are you reading today?" />
      </Section>

      {offline && (
        <Section>
          <ErrorNote message="You're offline. Books you downloaded are in Library." />
        </Section>
      )}

      {p && !p.onboarded && (
        <Section>
          <Card style={{ gap: 12 }}>
            <T style={{ fontFamily: font.medium }}>Set up your reading habit</T>
            <T style={{ color: color.muted, fontSize: 13.5 }}>Pick a daily goal and a yearly target. Two minutes.</T>
            <Button label="Set it up" onPress={() => router.push("/welcome")} />
          </Card>
        </Section>
      )}

      {p && (
        <Section>
          <Card style={{ flexDirection: "row", gap: 16 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Caption>STREAK</Caption>
              <T style={{ fontSize: 22, fontFamily: font.medium }}>{p.streak.current} {p.streak.current === 1 ? "day" : "days"}</T>
              <Caption style={{ color: p.streak.atRisk ? color.text : color.caption }}>
                {p.streak.doneToday ? "Today counts." : p.streak.atRisk ? "Read a minute to keep it." : "Read a minute today."}
              </Caption>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Caption>TODAY</Caption>
              <T style={{ fontSize: 22, fontFamily: font.medium }}>{hoursAndMinutes(p.minutesToday)}</T>
              <Caption>{p.dailyGoalMinutes ? `Goal ${p.dailyGoalMinutes} min` : "No daily goal"}</Caption>
            </View>
          </Card>
        </Section>
      )}

      {cont.data && cont.data.books.length > 0 && (
        <View style={{ gap: 12 }}>
          <Section>
            <T style={{ fontFamily: font.medium, fontSize: 16 }}>Continue</T>
          </Section>
          <BookShelf books={cont.data.books} progress={Object.fromEntries(cont.data.books.map((b) => [b.id, b.progressPercent]))} />
        </View>
      )}

      <View style={{ gap: 12 }}>
        <Section>
          <T style={{ fontFamily: font.medium, fontSize: 16 }}>Readers are opening</T>
        </Section>
        {trending.error ? (
          <Section>
            <ErrorNote message={trending.error} />
          </Section>
        ) : (
          trending.data && <BookShelf books={trending.data.books} />
        )}
      </View>
    </Screen>
  );
}
