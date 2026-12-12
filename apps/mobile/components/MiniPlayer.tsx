import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { usePlayer } from "@/lib/player";
import { color } from "@/lib/theme";
import { Caption, T } from "./ui";

/** The bar above the tabs while something plays. Tap to open the full player. */
export function MiniPlayer() {
  const { now, playing, toggle } = usePlayer();
  if (!now) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Now playing ${now.title}. Open player.`}
      onPress={() => router.push("/player")}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: color.card, borderTopWidth: 1, borderTopColor: color.border }}
    >
      <View style={{ flex: 1 }}>
        <T numberOfLines={1} style={{ fontSize: 13.5 }}>
          {now.title}
        </T>
        <Caption numberOfLines={1}>{now.chapterTitle || `Chapter ${now.chapter}`}</Caption>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? "Pause" : "Play"} onPress={toggle} hitSlop={12} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7, backgroundColor: color.raised, borderWidth: 1, borderColor: color.hairline }}>
        <T style={{ fontSize: 12.5, fontFamily: "Inter_600SemiBold" }}>{playing ? "Pause" : "Play"}</T>
      </Pressable>
    </Pressable>
  );
}
