import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Screen, Section } from "@/components/Screen";
import { Caption, Cover, ErrorNote, Loading, T } from "@/components/ui";
import type { ClubSummary } from "@/lib/social";
import { color, font } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

function ClubRow({ club }: { club: ClubSummary }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(`/clubs/${club.slug}`)}
      style={{ flexDirection: "row", gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: color.border }}
    >
      {club.book ? <Cover title={club.book.title} author={club.book.author} coverUrl={club.book.coverUrl} width={44} /> : null}
      <View style={{ flex: 1, gap: 4 }}>
        <T style={{ fontFamily: font.medium }}>{club.name}</T>
        {club.book ? <Caption>Reading {club.book.title}</Caption> : null}
        {club.description ? (
          <T numberOfLines={2} style={{ color: color.muted, fontSize: 13.5 }}>
            {club.description}
          </T>
        ) : null}
        <Caption>
          {club.members} {club.members === 1 ? "member" : "members"}
          {club.isPublic ? "" : " · private"}
          {club.role === "owner" ? " · you started it" : ""}
        </Caption>
      </View>
    </Pressable>
  );
}

export default function Clubs() {
  const { data, error, loading, refresh } = useApi<{ clubs: ClubSummary[]; mine: ClubSummary[] }>("/clubs");
  const mine = new Set(data?.mine.map((c) => c.id));
  const open = data?.clubs.filter((c) => !mine.has(c.id)) ?? [];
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
            <T style={{ fontFamily: font.medium, fontSize: 16 }}>Your clubs</T>
            {data.mine.length ? data.mine.map((c) => <ClubRow key={c.id} club={c} />) : <T style={{ color: color.muted }}>You haven't joined a club yet.</T>}
          </Section>
          <Section>
            <T style={{ fontFamily: font.medium, fontSize: 16 }}>Open clubs</T>
            {open.length ? open.map((c) => <ClubRow key={c.id} club={c} />) : <T style={{ color: color.muted }}>No other public clubs yet.</T>}
            <Caption>To start a club, use Folio on the web for now.</Caption>
          </Section>
        </>
      )}
    </Screen>
  );
}
