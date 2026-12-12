import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { BookShelf } from "@/components/BookRow";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, Card, ErrorNote, Loading, T } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { hoursAndMinutes } from "@/lib/limits";
import type { Profile } from "@/lib/social";
import { color, font } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card style={{ flexBasis: "47%", flexGrow: 1, gap: 4 }}>
      <Caption>{label}</Caption>
      <T style={{ fontSize: 20, fontFamily: font.medium }}>{value}</T>
    </Card>
  );
}

export default function PublicProfile() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const { data, error, loading, refresh, setData } = useApi<Profile>(`/users/${encodeURIComponent(username)}`);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function toggleFollow() {
    if (!data) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await api<{ social: Profile["social"] }>(`/users/${encodeURIComponent(username)}/follow`, { method: data.social.youFollow ? "DELETE" : "POST", body: {} });
      setData({ ...data, social: res.social });
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen top={false} onRefresh={() => void refresh()} refreshing={loading}>
      <Stack.Screen options={{ title: data?.profile.name ?? "" }} />
      {error ? (
        <Section>
          <ErrorNote message={error} />
        </Section>
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Section>
            <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
              <Avatar name={data.profile.name} url={data.profile.avatarUrl} size={60} />
              <View style={{ flex: 1, gap: 2 }}>
                <T style={{ fontFamily: font.medium, fontSize: 20, color: color.white }}>{data.profile.name}</T>
                <Caption>
                  @{data.profile.username}
                  {data.social.followsYou ? " · follows you" : ""}
                </Caption>
                <Caption>
                  {data.social.followers} {data.social.followers === 1 ? "follower" : "followers"} · {data.social.following} following
                </Caption>
              </View>
            </View>
            {data.profile.bio ? <T style={{ color: color.body }}>{data.profile.bio}</T> : null}
            {data.self ? (
              <Caption>This is how other readers see your profile.</Caption>
            ) : (
              <Button variant={data.social.youFollow ? "secondary" : "primary"} label={data.social.youFollow ? "Following" : "Follow"} busy={busy} onPress={toggleFollow} />
            )}
            <ErrorNote message={note} />
          </Section>
          <Section>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <Stat label="Streak" value={`${data.stats.streak.current} ${data.stats.streak.current === 1 ? "day" : "days"}`} />
              <Stat label="Longest" value={`${data.stats.streak.longest} ${data.stats.streak.longest === 1 ? "day" : "days"}`} />
              <Stat label="Time with books" value={hoursAndMinutes(data.stats.totals.minutesRead + data.stats.totals.minutesListened)} />
              <Stat label="Finished" value={String(data.stats.totals.booksFinished)} />
            </View>
          </Section>
          {data.reading.length > 0 && (
            <Section pad={false}>
              <T style={{ fontFamily: font.medium, fontSize: 16, paddingHorizontal: 20 }}>Reading now</T>
              <BookShelf books={data.reading} progress={Object.fromEntries(data.reading.map((b) => [b.id, b.progressPercent]))} />
            </Section>
          )}
          {data.finished.length > 0 && (
            <Section pad={false}>
              <T style={{ fontFamily: font.medium, fontSize: 16, paddingHorizontal: 20 }}>Finished</T>
              <BookShelf books={data.finished} />
            </Section>
          )}
          {data.reviews.length > 0 && (
            <Section>
              <T style={{ fontFamily: font.medium, fontSize: 16 }}>Reviews</T>
              {data.reviews.map((r) => (
                <View key={r.bookSlug} style={{ gap: 4, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: color.border }}>
                  <T style={{ fontFamily: font.medium, fontSize: 14 }}>
                    {r.bookTitle} <T style={{ color: color.muted, fontSize: 13 }}>· {r.rating} of 5</T>
                  </T>
                  {r.text ? (
                    <T numberOfLines={5} style={{ color: color.body, fontSize: 13.5 }}>
                      {r.text}
                    </T>
                  ) : null}
                </View>
              ))}
            </Section>
          )}
          <Section>
            <Caption>
              {data.stats.badges.length} of {data.stats.badgeCount} badges{data.stats.badges.length ? `: ${data.stats.badges.map((b) => b.title).join(", ")}` : ""}
            </Caption>
          </Section>
        </>
      )}
    </Screen>
  );
}
