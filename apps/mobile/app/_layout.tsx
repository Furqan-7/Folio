import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { useFonts } from "expo-font";
import * as Notifications from "expo-notifications";
import { router, Stack, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "@/lib/auth";
import { routeForUrl } from "@/lib/links";
import { PlayerProvider } from "@/lib/player";
import { flushQueued } from "@/lib/session";
import { color } from "@/lib/theme";

void SplashScreen.preventAutoHideAsync();

function Gate() {
  const { user, ready, offline } = useAuth();
  const segments = useSegments();
  const inAuth = segments[0] === "(auth)";

  useEffect(() => {
    if (!ready) return;
    void SplashScreen.hideAsync();
    if (!user && !offline && !inAuth) router.replace("/signin");
    if (user && inAuth) router.replace("/");
  }, [user, ready, offline, inAuth]);

  // Send reading time saved while offline as soon as the app comes back.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active" && user) void flushQueued();
    });
    return () => sub.remove();
  }, [user]);

  // Tapping a reminder opens the screen it's about.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const url = (r.notification.request.content.data as { url?: string | null } | undefined)?.url;
      router.push(routeForUrl(url) as never);
    });
    return () => sub.remove();
  }, []);

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: color.bg },
        headerTintColor: color.text,
        headerTitleStyle: { fontFamily: "Inter_500Medium", fontSize: 15 },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: color.bg },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="book/[slug]" options={{ title: "" }} />
      <Stack.Screen name="read/[slug]" options={{ headerShown: false }} />
      <Stack.Screen name="player" options={{ presentation: "modal", title: "Now playing" }} />
      <Stack.Screen name="settings" options={{ title: "Settings" }} />
      <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
      <Stack.Screen name="welcome" options={{ title: "Your reading habit" }} />
      <Stack.Screen name="people" options={{ title: "Find readers" }} />
      <Stack.Screen name="u/[username]" options={{ title: "" }} />
      <Stack.Screen name="clubs/index" options={{ title: "Book clubs" }} />
      <Stack.Screen name="clubs/[slug]" options={{ title: "" }} />
      <Stack.Screen name="challenges/index" options={{ title: "Challenges" }} />
      <Stack.Screen name="challenges/[id]" options={{ title: "" }} />
      <Stack.Screen name="wrapped" options={{ title: "Your year" }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: color.bg }} />;
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <PlayerProvider>
          <StatusBar style="light" />
          <Gate />
        </PlayerProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
