import { router } from "expo-router";
import { View } from "react-native";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, ErrorNote, Heading, T } from "@/components/ui";
import { clock } from "@/lib/limits";
import { usePlayer } from "@/lib/player";
import { color } from "@/lib/theme";

export default function Player() {
  const p = usePlayer();
  if (!p.now) {
    return (
      <Screen top={false}>
        <Section>
          <T style={{ color: color.muted }}>Nothing is playing. Open a book and choose Listen.</T>
          <Button variant="secondary" label="Close" onPress={() => router.back()} />
        </Section>
      </Screen>
    );
  }
  const n = p.now;
  const device = n.voice === "device";
  const fraction = p.duration ? Math.min(1, p.position / p.duration) : 0;
  return (
    <Screen top={false}>
      <Section>
        <Caption>{device ? "YOUR PHONE'S VOICE" : n.voice !== "device" ? n.voice.label.toUpperCase() : ""}</Caption>
        <Heading title={n.title} sub={n.author} size={24} />
        <T style={{ color: color.body }}>{n.chapterTitle || `Chapter ${n.chapter}`}</T>
        <Caption>
          CHAPTER {n.chapter} OF {n.chapterCount}
        </Caption>
      </Section>
      <Section>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }} style={{ height: 3, backgroundColor: "#262626", borderRadius: 2 }}>
          <View style={{ height: 3, width: `${fraction * 100}%`, backgroundColor: color.text, borderRadius: 2 }} />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Caption>{device ? `Sentence ${Math.round(p.position) + 1}` : clock(p.position)}</Caption>
          <Caption>{device ? `of ${p.duration}` : clock(p.duration)}</Caption>
        </View>
      </Section>
      <Section>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button variant="secondary" style={{ flex: 1 }} label={device ? "Back" : "−15 s"} onPress={() => p.seekBy(-15)} />
          <Button style={{ flex: 1.4 }} label={p.playing ? "Pause" : "Play"} onPress={p.toggle} />
          <Button variant="secondary" style={{ flex: 1 }} label={device ? "Skip" : "+30 s"} onPress={() => p.seekBy(30)} />
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button variant="secondary" style={{ flex: 1 }} label="Previous chapter" disabled={n.chapter <= 1} onPress={() => void p.goTo(n.chapter - 1)} />
          <Button variant="secondary" style={{ flex: 1 }} label="Next chapter" disabled={n.chapter >= n.chapterCount} onPress={() => void p.goTo(n.chapter + 1)} />
        </View>
        <ErrorNote message={p.error} />
        {device && <Caption>This book has no narration yet, so your phone reads it aloud. It keeps going while the screen is off on most phones.</Caption>}
        <Button variant="text" label="Stop listening" onPress={() => { p.stop(); router.back(); }} />
      </Section>
    </Screen>
  );
}
