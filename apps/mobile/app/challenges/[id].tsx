import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, ErrorNote, Loading, ProgressBar, T } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { hoursAndMinutes } from "@/lib/limits";
import { challengeProgress, challengeWhen, type ChallengeDetail } from "@/lib/social";
import { color, font } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

export default function Challenge() {
  const { id, invite } = useLocalSearchParams<{ id: string; invite?: string }>();
  const path = `/challenges/${encodeURIComponent(id)}`;
  const { data, error, loading, refresh } = useApi<ChallengeDetail>(`${path}${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function join() {
    setBusy(true);
    setNote(null);
    try {
      await api(`${path}/join`, { method: "POST", body: invite ? { invite } : {} });
      await refresh();
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : "Couldn't join. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const c = data?.challenge;
  return (
    <Screen top={false} onRefresh={() => void refresh()} refreshing={loading}>
      <Stack.Screen options={{ title: c?.title ?? "Challenge" }} />
      {error ? (
        <Section>
          <ErrorNote message={error} />
        </Section>
      ) : !data || !c ? (
        <Loading />
      ) : (
        <>
          <Section>
            <T style={{ color: color.body }}>
              {c.kind === "minutes" ? `Read or listen for ${hoursAndMinutes(c.target)}` : `Finish ${c.target} ${c.target === 1 ? "book" : "books"}`} between {c.startsOn} and {c.endsOn}.
            </T>
            <Caption>
              {challengeWhen(c)}
              {c.club ? ` · ${c.club.name}` : ""}
            </Caption>
            {c.club ? <Button variant="secondary" label="Open the club" onPress={() => router.push(`/clubs/${c.club!.slug}`)} /> : null}
            {!data.joined && c.state !== "ended" ? <Button label="Join the challenge" busy={busy} onPress={join} /> : null}
            <ErrorNote message={note} />
          </Section>
          <Section>
            <T style={{ fontFamily: font.medium, fontSize: 16 }}>Standings</T>
            {data.standings.length === 0 ? <T style={{ color: color.muted }}>Nobody has joined yet.</T> : null}
            {data.standings.map((r, i) => {
              const p = challengeProgress(c.kind, r.progress, c.target);
              return (
                <Pressable
                  key={`${r.username ?? r.name}-${i}`}
                  disabled={!r.username}
                  onPress={() => r.username && router.push(`/u/${r.username}`)}
                  style={{ gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: color.border }}
                >
                  <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
                    <Caption style={{ width: 22 }}>{r.rank}</Caption>
                    <Avatar name={r.name} url={r.avatarUrl} size={28} />
                    <T style={{ flex: 1, fontFamily: r.you ? font.medium : font.regular }} numberOfLines={1}>
                      {r.you ? "You" : r.name}
                    </T>
                    <Caption>{r.done ? "done" : `${Math.round(p.share * 100)}%`}</Caption>
                  </View>
                  <ProgressBar share={p.share} />
                  <Caption>{p.label}</Caption>
                </Pressable>
              );
            })}
            <Caption>Progress counts time and books from the challenge's dates only.</Caption>
          </Section>
        </>
      )}
    </Screen>
  );
}
