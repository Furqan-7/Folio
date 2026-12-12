import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, Cover, ErrorNote, Heading, Loading, Pill, T } from "@/components/ui";
import { hoursAndMinutes } from "@/lib/limits";
import { ago, feedLine, type FeedItem, type LeaderRow } from "@/lib/social";
import { color, font } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

function openPerson(username: string | null) {
  if (username) router.push(`/u/${username}`);
}

function Feed() {
  const feed = useApi<{ items: FeedItem[]; following: number }>("/me/feed");
  if (feed.error) return <ErrorNote message={feed.error} />;
  if (!feed.data) return <Loading />;
  if (feed.data.items.length === 0) {
    return (
      <T style={{ color: color.muted }}>
        {feed.data.following === 0
          ? "Follow other readers to see what they start, finish and review here."
          : "Nothing in the last 30 days from the readers you follow."}
      </T>
    );
  }
  return (
    <View>
      {feed.data.items.map((item, i) => (
        <View key={`${item.kind}-${item.user.id}-${item.at}-${i}`} style={{ flexDirection: "row", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: color.border }}>
          <Pressable accessibilityRole="link" accessibilityLabel={item.user.name} onPress={() => openPerson(item.user.username)}>
            <Avatar name={item.user.name} url={item.user.avatarUrl} size={34} />
          </Pressable>
          <View style={{ flex: 1, gap: 4 }}>
            <T style={{ fontSize: 14 }}>
              <T style={{ fontFamily: font.medium, fontSize: 14 }} onPress={() => openPerson(item.user.username)}>
                {item.user.name}
              </T>{" "}
              <T style={{ color: color.body, fontSize: 14 }}>{feedLine(item)}</T>
            </T>
            {item.kind === "review" && item.text ? (
              <T numberOfLines={4} style={{ color: color.muted, fontSize: 13.5 }}>
                {item.text}
              </T>
            ) : null}
            <Caption>{ago(item.at)}</Caption>
          </View>
          {item.book ? (
            <Pressable accessibilityRole="link" accessibilityLabel={item.book.title} onPress={() => router.push(`/book/${item.book!.slug}`)}>
              <Cover title={item.book.title} author={item.book.author} coverUrl={item.book.coverUrl} width={40} />
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function Leaderboard() {
  const [period, setPeriod] = useState<"week" | "month">("week");
  const board = useApi<{ rows: LeaderRow[] }>(`/me/leaderboard?period=${period}`);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pill label="This week" active={period === "week"} onPress={() => setPeriod("week")} />
        <Pill label="This month" active={period === "month"} onPress={() => setPeriod("month")} />
      </View>
      {board.error ? (
        <ErrorNote message={board.error} />
      ) : !board.data ? (
        <Loading />
      ) : (
        board.data.rows.map((r) => (
          <Pressable
            key={r.id}
            accessibilityRole={r.username ? "link" : undefined}
            onPress={() => openPerson(r.username)}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: color.border }}
          >
            <Caption style={{ width: 22 }}>{r.rank}</Caption>
            <Avatar name={r.name} url={r.avatarUrl} size={30} />
            <T style={{ flex: 1, fontFamily: r.you ? font.medium : font.regular }} numberOfLines={1}>
              {r.you ? "You" : r.name}
            </T>
            <T style={{ color: color.body, fontSize: 13.5 }}>{hoursAndMinutes(r.minutes)}</T>
          </Pressable>
        ))
      )}
      <Caption>Minutes read and listened, by you and the readers you follow.</Caption>
    </View>
  );
}

export default function Friends() {
  const [tab, setTab] = useState<"feed" | "board">("feed");
  return (
    <Screen>
      <Section>
        <Heading title="Friends," sub="and what they're reading." />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button variant="secondary" label="Find readers" onPress={() => router.push("/people")} />
          <Button variant="secondary" label="Book clubs" onPress={() => router.push("/clubs")} />
          <Button variant="secondary" label="Challenges" onPress={() => router.push("/challenges")} />
        </View>
      </Section>
      <Section>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pill label="Feed" active={tab === "feed"} onPress={() => setTab("feed")} />
          <Pill label="Leaderboard" active={tab === "board"} onPress={() => setTab("board")} />
        </View>
        {tab === "feed" ? <Feed /> : <Leaderboard />}
      </Section>
    </Screen>
  );
}
