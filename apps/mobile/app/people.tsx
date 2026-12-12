import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { Screen, Section } from "@/components/Screen";
import { Caption, ErrorNote, Field, Loading, T } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import type { PersonRef } from "@/lib/social";
import { color, font } from "@/lib/theme";

type Found = PersonRef & { bio: string | null };

export default function People() {
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<Found[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return setPeople(null);
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const res = await api<{ people: Found[] }>(`/people?q=${encodeURIComponent(term)}`, { signal: ctl.signal });
        setPeople(res.people);
        setError(null);
      } catch (e) {
        if (!ctl.signal.aborted) setError(e instanceof ApiError ? e.message : "Search failed.");
      } finally {
        setBusy(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  return (
    <Screen top={false}>
      <Section>
        <Field label="Name or username" value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} placeholder="At least 2 letters" />
        <Caption>Only readers with a public profile can be found.</Caption>
      </Section>
      <Section>
        <ErrorNote message={error} />
        {busy && !people ? <Loading /> : null}
        {people?.length === 0 ? <T style={{ color: color.muted }}>No readers match that.</T> : null}
        {people?.map((p) => (
          <Pressable
            key={p.username}
            accessibilityRole="link"
            onPress={() => router.push(`/u/${p.username}`)}
            style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: color.border }}
          >
            <Avatar name={p.name} url={p.avatarUrl} />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: font.medium }}>{p.name}</T>
              <Caption>@{p.username}</Caption>
              {p.bio ? (
                <T numberOfLines={1} style={{ color: color.muted, fontSize: 13 }}>
                  {p.bio}
                </T>
              ) : null}
            </View>
          </Pressable>
        ))}
      </Section>
    </Screen>
  );
}
