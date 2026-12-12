import { Image } from "react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type PressableProps, type TextInputProps, type TextProps, type ViewProps } from "react-native";
import { fileUrl } from "@/lib/config";
import { color, font } from "@/lib/theme";

export function T({ style, ...p }: TextProps) {
  return <Text {...p} style={[s.text, style]} />;
}

export function Caption({ style, ...p }: TextProps) {
  return <Text {...p} style={[s.caption, style]} />;
}

/** Two-tone heading: the first line white, the second grey, as on the landing page. */
export function Heading({ title, sub, size = 28 }: { title: string; sub?: string; size?: number }) {
  return (
    <Text accessibilityRole="header" style={[s.heading, { fontSize: size, lineHeight: size * 1.18 }]}>
      <Text style={{ color: color.white }}>{title}</Text>
      {sub ? <Text style={{ color: color.sub }}>{`\n${sub}`}</Text> : null}
    </Text>
  );
}

export function Card({ style, ...p }: ViewProps) {
  return <View {...p} style={[s.card, style]} />;
}

export function Button({
  label,
  variant = "primary",
  busy,
  disabled,
  style,
  ...p
}: PressableProps & { label: string; variant?: "primary" | "secondary" | "text"; busy?: boolean }) {
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      {...p}
      style={(state) => [
        s.button,
        variant === "primary" ? s.primary : variant === "secondary" ? s.secondary : s.textButton,
        state.pressed && { opacity: 0.85 },
        off && { opacity: 0.6 },
        typeof style === "function" ? style(state) : style,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={variant === "primary" ? "#161616" : color.text} />
      ) : (
        <Text style={[s.buttonLabel, { color: variant === "primary" ? "#161616" : color.text }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, error, help, ...p }: TextInputProps & { label: string; error?: string; help?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        placeholderTextColor="#555"
        selectionColor={color.sub}
        {...p}
        accessibilityLabel={label}
        style={[s.input, error ? { borderColor: color.errorBorder } : null, p.style]}
      />
      {error ? <Caption style={{ color: color.error }}>{error}</Caption> : help ? <Caption>{help}</Caption> : null}
    </View>
  );
}

export function Pill({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={[s.pill, active && { backgroundColor: color.text, borderColor: color.text }]}
    >
      <Text style={[s.pillText, active && { color: "#161616" }]}>{label}</Text>
    </Pressable>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View accessibilityRole="alert" style={s.errorNote}>
      <Text style={{ color: color.error, fontFamily: font.regular, fontSize: 13 }}>{message}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ padding: 40, alignItems: "center" }}>
      <ActivityIndicator color={color.muted} />
    </View>
  );
}

/** A cover image, or Folio's own typeset cover when the edition has none. Never a stock image. */
export function Cover({ title, author, coverUrl, width = 96 }: { title: string; author: string; coverUrl: string | null; width?: number }) {
  const height = width * 1.5;
  const uri = fileUrl(coverUrl);
  if (uri) {
    return <Image source={{ uri }} accessibilityIgnoresInvertColors style={[s.cover, { width, height }]} />;
  }
  const words = title.split(" ");
  const cut = Math.ceil(words.length / 2);
  // Small enough that the longest word fits on one line (Inter is about 0.6em per letter).
  const pad = width / 9;
  const longest = Math.max(...words.map((w) => w.length), 1);
  const size = Math.max(7, Math.min(Math.round(width / 7), Math.floor((width - pad * 2 - 2) / (longest * 0.6))));
  return (
    <View style={[s.cover, { width, height, padding: pad, justifyContent: "space-between" }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={{ fontFamily: font.medium, fontSize: size, lineHeight: size * 1.15, letterSpacing: -0.4 }}>
        <Text style={{ color: color.white }}>{words.slice(0, cut).join(" ")} </Text>
        <Text style={{ color: color.sub }}>{words.slice(cut).join(" ")}</Text>
      </Text>
      <Text numberOfLines={2} style={{ fontFamily: font.mono, fontSize: Math.max(7, size * 0.6), color: color.muted, textTransform: "uppercase" }}>
        {author}
      </Text>
    </View>
  );
}

export const s = StyleSheet.create({
  text: { color: color.text, fontFamily: font.regular, fontSize: 14.5, lineHeight: 21, letterSpacing: -0.1 },
  caption: { color: color.caption, fontFamily: font.mono, fontSize: 11, letterSpacing: 0.2 },
  heading: { fontFamily: font.medium, letterSpacing: -1 },
  card: { backgroundColor: color.card, borderColor: color.border, borderWidth: 1, borderRadius: 10, padding: 16 },
  button: { height: 40, borderRadius: 7, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  primary: { backgroundColor: "#ececec", borderColor: "rgba(255,255,255,0.7)" },
  secondary: { backgroundColor: color.raised, borderColor: color.hairline },
  textButton: { backgroundColor: "transparent", borderColor: "transparent", paddingHorizontal: 4 },
  buttonLabel: { fontFamily: font.semibold, fontSize: 13, letterSpacing: -0.1 },
  label: { color: color.text, fontFamily: font.medium, fontSize: 13 },
  input: {
    height: 44,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: color.hairline,
    backgroundColor: color.card,
    paddingHorizontal: 12,
    color: color.white,
    fontFamily: font.regular,
    fontSize: 15,
  },
  pill: { borderWidth: 1, borderColor: color.hairline, backgroundColor: color.card, borderRadius: 999, paddingHorizontal: 12, height: 32, justifyContent: "center" },
  pillText: { color: color.text, fontFamily: font.medium, fontSize: 12.5 },
  errorNote: { borderWidth: 1, borderColor: color.errorBorder, backgroundColor: "#1a1212", borderRadius: 7, padding: 12 },
  cover: { borderRadius: 6, borderWidth: 1, borderColor: "#2a2a2a", backgroundColor: color.card, overflow: "hidden" },
});

/** A thin progress bar, 0–1. Decorative: say the value in text beside it. */
export function ProgressBar({ share }: { share: number }) {
  return (
    <View accessibilityElementsHidden style={{ height: 6, borderRadius: 3, backgroundColor: color.raised, overflow: "hidden" }}>
      <View style={{ width: `${Math.round(share * 100)}%`, height: 6, borderRadius: 3, backgroundColor: color.sub }} />
    </View>
  );
}
