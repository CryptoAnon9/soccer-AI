import { Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { colors, fonts } from "@/lib/constants";

/** Wazza mark: a W with a dot above it (a player celebrating, arms up). */
export function Mark({ size = 28, inverted = false }: { size?: number; inverted?: boolean }) {
  // On dark screens the tile drops away and the white W sits on the black itself; the head glows volt either way.
  const bg = inverted ? "transparent" : colors.ink;
  const fg = "#fff";
  const head = colors.brand;
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Rect width="32" height="32" rx="9" fill={bg} />
      <Path
        d="M6.2 11.2 L10.6 23.6 L16 15.4 L21.4 23.6 L25.8 11.2"
        fill="none"
        stroke={fg}
        strokeWidth={3.3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="16" cy="9.2" r="2.6" fill={head} />
    </Svg>
  );
}

export default function Logo({ size = 28, light = false }: { size?: number; light?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Mark size={size} inverted={light} />
      <Text
        style={{
          fontFamily: fonts.displayBlack,
          fontSize: size * 0.95,
          letterSpacing: 0.5,
          color: light ? "#fff" : colors.ink,
          transform: [{ skewX: "-8deg" }],
        }}
      >
        WAZZA
      </Text>
    </View>
  );
}
