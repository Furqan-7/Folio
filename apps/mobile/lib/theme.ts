import { Platform } from "react-native";

/** The design file's palette and type, as React Native values. */
export const color = {
  bg: "#0f0f0f",
  card: "#141414",
  raised: "#1d1d1d",
  border: "#232323",
  hairline: "#2b2b2b",
  text: "#ededed",
  white: "#ffffff",
  sub: "#a9a9a9",
  body: "#bcbcbc",
  muted: "#8a8a8a",
  caption: "#666666",
  error: "#d98c8c",
  errorBorder: "#8a4a4a",
};

export const font = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  mono: Platform.select({ ios: "Menlo", default: "monospace" }),
};

export const heatLevels = ["#1c1c1c", "#3d3d3d", "#6b6b6b", "#a9a9a9", "#ececec"];
