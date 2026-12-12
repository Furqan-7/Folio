import { router } from "expo-router";
import { useEffect } from "react";
import { Pressable, View } from "react-native";
import { Screen, Section } from "@/components/Screen";
import { Caption, ErrorNote, Loading, T } from "@/components/ui";
import { api } from "@/lib/api";
import { routeForUrl } from "@/lib/links";
import { color, font } from "@/lib/theme";
import type { AppNotification } from "@/lib/types";
import { useApi } from "@/lib/useApi";

export default function Notifications() {
  const { data, error, loading, refresh } = useApi<{ notifications: AppNotification[]; unread: number }>("/me/notifications?limit=50");

  // Opening the list marks everything read.
  useEffect(() => {
    if (data?.unread) void api("/me/notifications/read", { body: {} }).catch(() => undefined);
  }, [data?.unread]);

  return (
    <Screen top={false} onRefresh={() => void refresh()} refreshing={loading}>
      <Section>
        {error ? (
          <ErrorNote message={error} />
        ) : !data ? (
          <Loading />
        ) : data.notifications.length === 0 ? (
          <T style={{ color: color.muted }}>Nothing yet. Reminders, streak alerts, new books and badges show up here.</T>
        ) : (
          data.notifications.map((n) => (
            <Pressable key={n.id} accessibilityRole="link" onPress={() => router.push(routeForUrl(n.url) as never)} style={{ flexDirection: "row", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.border }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: n.readAt ? "transparent" : color.text }} />
              <View style={{ flex: 1, gap: 3 }}>
                <T style={{ fontFamily: font.medium }}>{n.title}</T>
                <T style={{ color: color.muted, fontSize: 13.5 }}>{n.body}</T>
                <Caption>{new Date(n.createdAt).toLocaleString()}</Caption>
              </View>
            </Pressable>
          ))
        )}
      </Section>
    </Screen>
  );
}
