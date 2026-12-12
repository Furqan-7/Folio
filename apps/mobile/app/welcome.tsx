import { DAILY_MINUTES_CHOICES } from "@folio/shared";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, ErrorNote, Heading, Loading, Pill, T } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { font } from "@/lib/theme";
import type { Genre } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const YEARLY = [6, 12, 24, 52];

export default function Welcome() {
  const genres = useApi<{ genres: Genre[] }>("/genres");
  const [picked, setPicked] = useState<number[]>([]);
  const [daily, setDaily] = useState<number>(15);
  const [yearly, setYearly] = useState(12);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function done() {
    setBusy(true);
    setError(null);
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      await api("/me/onboarding", { body: { genreIds: picked, dailyGoalMinutes: daily, yearlyGoal: yearly, timezone } });
      router.replace("/");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That didn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen top={false}>
      <Section>
        <Heading title="A little every day." sub="Set your pace." size={26} />
      </Section>
      <Section>
        <T style={{ fontFamily: font.medium }}>What do you like to read?</T>
        {!genres.data ? (
          <Loading />
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {genres.data.genres.map((g) => (
              <Pill key={g.id} label={g.name} active={picked.includes(g.id)} onPress={() => setPicked((p) => (p.includes(g.id) ? p.filter((x) => x !== g.id) : [...p, g.id]))} />
            ))}
          </View>
        )}
      </Section>
      <Section>
        <T style={{ fontFamily: font.medium }}>Minutes a day</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {DAILY_MINUTES_CHOICES.map((m) => (
            <Pill key={m} label={`${m} min`} active={daily === m} onPress={() => setDaily(m)} />
          ))}
        </View>
      </Section>
      <Section>
        <T style={{ fontFamily: font.medium }}>Books this year</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {YEARLY.map((y) => (
            <Pill key={y} label={String(y)} active={yearly === y} onPress={() => setYearly(y)} />
          ))}
        </View>
        <Caption>You can change these any time in Settings on the web.</Caption>
      </Section>
      <Section>
        <ErrorNote message={error} />
        <Button label="Start reading" busy={busy} onPress={() => void done()} />
      </Section>
    </Screen>
  );
}
