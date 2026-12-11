import { Text, View } from "react-native";
import Svg, { Circle, Line, Rect } from "react-native-svg";
import { colors, fonts } from "@/lib/constants";

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Rect width="32" height="32" rx="9" fill={colors.kit} />
      <Rect x="6" y="5" width="20" height="22" rx="2" fill="none" stroke="#fff" strokeWidth="1.8" />
      <Line x1="6" y1="16" x2="26" y2="16" stroke="#fff" strokeWidth="1.8" />
      <Circle cx="16" cy="16" r="4.2" fill="none" stroke="#fff" strokeWidth="1.8" />
      <Circle cx="16" cy="16" r="1.6" fill={colors.yellow} />
    </Svg>
  );
}

export default function Logo({ size = 28, light = false }: { size?: number; light?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Mark size={size} />
      <Text style={{ fontFamily: fonts.display, fontSize: size * 0.95, color: light ? "#fff" : colors.ink }}>Pitchside</Text>
    </View>
  );
}
