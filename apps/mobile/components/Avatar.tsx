import { Image, Text, View } from "react-native";
import { fileUrl } from "@/lib/config";
import { initials } from "@/lib/social";
import { color, font } from "@/lib/theme";

/** A reader's photo, or their initials on a dark disc. */
export function Avatar({ name, url, size = 36 }: { name: string; url: string | null; size?: number }) {
  const uri = fileUrl(url);
  if (uri) return <Image source={{ uri }} accessibilityIgnoresInvertColors style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.raised }} />;
  return (
    <View accessibilityElementsHidden style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.raised, borderWidth: 1, borderColor: color.hairline, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: color.sub, fontFamily: font.medium, fontSize: size * 0.36 }}>{initials(name)}</Text>
    </View>
  );
}
