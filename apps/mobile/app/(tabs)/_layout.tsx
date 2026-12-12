import { BottomTabBar, Tabs } from "expo-router/js-tabs";
import { Text } from "react-native";
import { MiniPlayer } from "@/components/MiniPlayer";
import { color, font } from "@/lib/theme";

function Label({ text, focused }: { text: string; focused: boolean }) {
  return <Text style={{ fontFamily: font.medium, fontSize: 11.5, color: focused ? color.white : color.muted }}>{text}</Text>;
}

/** Glyphs drawn from the Folio mark's dot grid, so the tab bar needs no icon font. */
function Dots({ n, focused }: { n: number; focused: boolean }) {
  return (
    <Text accessibilityElementsHidden style={{ fontSize: 14, letterSpacing: 1, color: focused ? color.white : "#4a4a4a" }}>
      {"•".repeat(n)}
    </Text>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => (
        <>
          <MiniPlayer />
          <BottomTabBar {...props} />
        </>
      )}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: color.bg },
        tabBarStyle: { backgroundColor: color.bg, borderTopColor: color.border },
      }}
    >
      {(
        [
          ["index", "Home", 1],
          ["explore", "Explore", 2],
          ["library", "Library", 3],
          ["friends", "Friends", 4],
          ["profile", "Progress", 5],
        ] as const
      ).map(([name, title, n]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarLabel: ({ focused }) => <Label text={title} focused={focused} />,
            tabBarIcon: ({ focused }) => <Dots n={n} focused={focused} />,
          }}
        />
      ))}
    </Tabs>
  );
}
