import { router } from "expo-router";
import { View } from "react-native";
import { Heatmap } from "@/components/Heatmap";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, Card, ErrorNote, Heading, Loading, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { hoursAndMinutes } from "@/lib/limits";
import { color, font } from "@/lib/theme";
import type { HabitStats } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card style={{ flexBasis: "47%", flexGrow: 1, gap: 4 }}>
      <Caption>{label}</Caption>
      <T style={{ fontSize: 22, fontFamily: font.medium }}>{value}</T>
      {note ? <T style={{ color: color.muted, fontSize: 12.5 }}>{note}</T> : null}
    </Card>
  );
}

export default function Profile() {
  const { user, signOut } = useAuth();
  const stats = useApi<HabitStats>(user ? "/me/stats" : null);
  const d = stats.data;

  return (
    <Screen onRefresh={() => void stats.refresh()} refreshing={stats.loading}>
      <Section>
        <Heading title="Your progress," sub={`${user?.name.split(" ")[0] ?? "reader"}.`} />
      </Section>
      {stats.error && (
        <Section>
          <ErrorNote message={stats.error} />
        </Section>
      )}
      {!d ? (
        !stats.error && <Loading />
      ) : (
        <>
          <Section>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <Tile label="Current streak" value={`${d.streak.current} ${d.streak.current === 1 ? "day" : "days"}`} note={d.streak.doneToday ? "Today counts." : "Read a minute today."} />
              <Tile label="Longest" value={`${d.streak.longest} ${d.streak.longest === 1 ? "day" : "days"}`} note={`${d.streak.freezesLeft} ${d.streak.freezesLeft === 1 ? "freeze" : "freezes"} left`} />
              <Tile label="Today" value={hoursAndMinutes(d.daily.minutes)} note={d.daily.goal ? `Goal ${d.daily.goal} min` : undefined} />
              <Tile label={`${d.goal.year} goal`} value={d.goal.target ? `${d.goal.done} / ${d.goal.target}` : `${d.goal.done} books`} note={d.goal.target ? undefined : "No yearly goal set"} />
            </View>
          </Section>
          <Section>
            <T style={{ fontFamily: font.medium, fontSize: 16 }}>Every day you read</T>
            <Heatmap heatmap={d.heatmap} frozen={d.streak.frozenDates} />
            <Caption>A day counts after 1 minute of reading or listening. Times are in {d.timezone}.</Caption>
          </Section>
          <Section>
            <T style={{ fontFamily: font.medium, fontSize: 16 }}>All time</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <Tile label="Reading" value={hoursAndMinutes(d.totals.minutesRead)} />
              <Tile label="Listening" value={hoursAndMinutes(d.totals.minutesListened)} />
              <Tile label="Pages" value={String(d.totals.pagesRead)} note={`Pages of ${d.totals.wordsPerPage} words`} />
              <Tile label="Finished" value={String(d.totals.booksFinished)} />
            </View>
          </Section>
          <Section>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <T style={{ fontFamily: font.medium, fontSize: 16 }}>Badges</T>
              <Caption>
                {d.badges.filter((b) => b.earnedAt).length} OF {d.badges.length}
              </Caption>
            </View>
            {d.badges.map((b) => (
              <View key={b.id} style={{ flexDirection: "row", gap: 12, alignItems: "center", opacity: b.earnedAt ? 1 : 0.5 }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: b.earnedAt ? color.text : "#333", backgroundColor: b.earnedAt ? color.text : "transparent" }} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontSize: 14 }}>{b.title}</T>
                  <Caption>{b.earnedAt ? `Earned ${b.earnedAt.slice(0, 10)}` : b.description}</Caption>
                </View>
              </View>
            ))}
          </Section>
        </>
      )}
      <Section>
        <Button variant="secondary" label="Your year in books" onPress={() => router.push("/wrapped")} />
        {user?.username ? <Button variant="secondary" label="Your public profile" onPress={() => router.push(`/u/${user.username}`)} /> : null}
        <Button variant="secondary" label="Settings" onPress={() => router.push("/settings")} />
        <Button variant="secondary" label="Notifications" onPress={() => router.push("/notifications")} />
        <Button variant="text" label="Sign out" onPress={() => void signOut()} />
      </Section>
    </Screen>
  );
}
