import type { ExpoConfig } from "expo/config";

/**
 * Folio for iOS and Android. EXPO_PUBLIC_API_URL points the app at the API (in development, your
 * computer's LAN address, e.g. http://192.168.1.20:4000, since "localhost" on a phone is the phone).
 * EAS_PROJECT_ID is filled in by `eas init`; push tokens need it.
 */
const config: ExpoConfig = {
  name: "Folio",
  slug: "folio",
  scheme: "folio",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "dark",
  backgroundColor: "#0f0f0f",
  icon: "./assets/icon.png",
  ios: {
    bundleIdentifier: "app.folio.reader",
    supportsTablet: true,
    infoPlist: { UIBackgroundModes: ["audio"], ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: "app.folio.reader",
    adaptiveIcon: { foregroundImage: "./assets/icon.png", backgroundColor: "#0f0f0f" },
    permissions: ["POST_NOTIFICATIONS"],
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    ["expo-audio", { microphonePermission: false, enableBackgroundPlayback: true }],
    ["expo-notifications", { color: "#ececec" }],
    "expo-font",
    ["expo-splash-screen", { image: "./assets/icon.png", imageWidth: 120, backgroundColor: "#0f0f0f" }],
  ],
  experiments: { typedRoutes: false },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000",
    webUrl: process.env.EXPO_PUBLIC_WEB_URL ?? "http://localhost:3000",
    eas: process.env.EAS_PROJECT_ID ? { projectId: process.env.EAS_PROJECT_ID } : undefined,
  },
};

export default config;
