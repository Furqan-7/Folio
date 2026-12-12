import type { ReactNode } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color } from "@/lib/theme";

export function Screen({ children, onRefresh, refreshing = false, top = true }: { children: ReactNode; onRefresh?: () => void; refreshing?: boolean; top?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: color.bg }}
      contentContainerStyle={{ paddingTop: top ? insets.top + 16 : 16, paddingBottom: 40, gap: 28 }}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={color.muted} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

export function Section({ children, pad = true }: { children: ReactNode; pad?: boolean }) {
  return <View style={{ gap: 12, paddingHorizontal: pad ? 20 : 0 }}>{children}</View>;
}
