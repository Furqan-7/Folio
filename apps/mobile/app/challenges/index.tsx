import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Screen, Section } from "@/components/Screen";
import { Caption, ErrorNote, Loading, ProgressBar, T } from "@/components/ui";
import { challengeProgress, challengeWhen, type MyChallenge, type OpenChallenge } from "@/lib/social";
import { color, font } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

export default function Challenges() {
  const { data, error, loading, refresh } = useApi<{ challenges: MyChallenge[]; open: OpenChallenge[] }>("/me/challenges");
  return (
    <Screen top={false} onRefresh={() => void refresh()} refreshing={loading}>
      {error ? (
        <Section>
          <ErrorNote message={error} />
        </Section>
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Section>
            <T style={{ fontFamily: font.medium, fontSize: 16 }}>Your challenges</T>
            {data.challenges.length === 0 ? <T style={{ color: color.muted }}>You're not in a challenge yet. Join one from a club, or from a link a friend sends you.</T> : null}
            {data.challenges.map((c) => {
              const p = c.you ? challengeProgress(c.kind, c.you.progress, c.target) : null;
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="link"
                  onPress={() => router.push(`/challenges/${c.id}`)}
                  style={{ gap: 8, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: color.border }}
                >
                  <T style={{ fontFamily: font.medium }}>{c.title}</T>
                  <Caption>
                    {challengeWhen(c)} · {c.members} {c.members === 1 ? "reader" : "readers"}
                    {c.you ? ` · you're #${c.you.rank}` : ""}
                  </Caption>
                  {p ? (
                    <>
                      <ProgressBar share={p.share} />
                      <Caption>
                        {p.label}
                        {c.you?.done ? " · done" : ""}
                      </Caption>
                    </>
                  ) : null}
                </Pressable>
              );
            })}
          </Section>
          {data.open.length > 0 && (
            <Section>
              <T style={{ fontFamily: font.medium, fontSize: 16 }}>In your clubs</T>
              {data.open.map((c) => (
                <Pressable
                  key={c.id}
                  accessibilityRole="link"
                  onPress={() => router.push(`/challenges/${c.id}`)}
                  style={{ gap: 4, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.border }}
                >
                  <T style={{ fontFamily: font.medium }}>{c.title}</T>
                  <Caption>
                    {c.club} · {c.startsOn} to {c.endsOn}
                  </Caption>
                </Pressable>
              ))}
            </Section>
          )}
          <Section>
            <Caption>To start a challenge, use Folio on the web for now.</Caption>
          </Section>
        </>
      )}
    </Screen>
  );
}
