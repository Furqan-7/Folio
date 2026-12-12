import { addDays } from "@folio/shared";
import { useMemo, useRef, useState } from "react";
import { ScrollView, View, type ScrollViewInstance } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { hoursAndMinutes } from "@/lib/limits";
import { color, heatLevels } from "@/lib/theme";
import type { HabitStats } from "@/lib/types";
import { Caption, T } from "./ui";

const CELL = 11;
const GAP = 3;

function level(minutes: number) {
  if (minutes <= 0) return 0;
  if (minutes < 10) return 1;
  if (minutes < 30) return 2;
  if (minutes < 60) return 3;
  return 4;
}

/** Every day of the last year, a square per day, darker grey to white by minutes. Tap a day for its numbers. */
export function Heatmap({ heatmap, frozen }: { heatmap: HabitStats["heatmap"]; frozen: string[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  const byDate = useMemo(() => new Map(heatmap.days.map((d) => [d.date, d])), [heatmap.days]);
  const frozenSet = useMemo(() => new Set(frozen), [frozen]);
  const cells: { date: string; x: number; y: number }[] = [];
  for (let d = heatmap.from, i = 0; d <= heatmap.to; d = addDays(d, 1), i += 1) {
    cells.push({ date: d, x: Math.floor(i / 7) * (CELL + GAP), y: (i % 7) * (CELL + GAP) });
  }
  const width = (Math.floor((cells.length - 1) / 7) + 1) * (CELL + GAP);
  const day = picked ? byDate.get(picked) : null;
  const total = heatmap.days.filter((d) => d.read + d.listen > 0).length;

  return (
    <View style={{ gap: 10 }}>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}>
        <Svg width={width} height={7 * (CELL + GAP)} accessibilityLabel={`Reading on ${total} days in the last year`}>
          {cells.map((c) => {
            const d = byDate.get(c.date);
            const m = (d?.read ?? 0) + (d?.listen ?? 0);
            const isFrozen = frozenSet.has(c.date);
            return (
              <Rect
                key={c.date}
                x={c.x}
                y={c.y}
                width={CELL}
                height={CELL}
                rx={2.5}
                fill={heatLevels[level(m)]}
                stroke={picked === c.date ? color.white : isFrozen ? "#8a8a8a" : "none"}
                strokeDasharray={isFrozen && picked !== c.date ? "2 1.5" : undefined}
                strokeWidth={1}
                onPress={() => setPicked(c.date)}
              />
            );
          })}
        </Svg>
      </ScrollView>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Caption>Less</Caption>
        {heatLevels.map((c) => (
          <View key={c} style={{ width: CELL, height: CELL, borderRadius: 2.5, backgroundColor: c }} />
        ))}
        <Caption>More</Caption>
      </View>
      <T style={{ color: color.muted, fontSize: 13 }} accessibilityLiveRegion="polite">
        {picked
          ? `${picked}: ${day ? `${hoursAndMinutes(day.read)} read, ${hoursAndMinutes(day.listen)} listened` : frozenSet.has(picked) ? "kept by a freeze" : "no reading"}`
          : "Tap a day to see it."}
      </T>
    </View>
  );
}
