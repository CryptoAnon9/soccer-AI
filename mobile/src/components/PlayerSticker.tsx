import { LinearGradient } from "expo-linear-gradient";
import { MapPin } from "lucide-react-native";
import { Text, View } from "react-native";
import Svg, { Circle, Text as SvgText } from "react-native-svg";
import { PositionBox } from "@/components/ui";
import { ageGroup, colors, fonts, GENDER_LABEL, shortLevel } from "@/lib/constants";

export type StickerAthlete = {
  first_name: string; last_initial: string; birth_year: number; gender: string; level: string; positions: string[];
  town?: string | null; looking_for_team?: boolean;
};

/** Collectible player card: foil edge, kit band with outlined age group, name, shirt-number positions. */
export default function PlayerSticker({ a, size = "md" }: { a: StickerAthlete; size?: "sm" | "md" }) {
  const sm = size === "sm";
  const band = sm ? 92 : 132;
  const ageSize = sm ? 66 : 100;
  return (
    <LinearGradient
      colors={["#cfcfcf", "#f7f7f7", "#b8b8b8", "#ececec"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 22, padding: 3, shadowColor: colors.ink, shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 }}
    >
      <View style={{ borderRadius: 19, overflow: "hidden", backgroundColor: colors.paper }}>
        <View style={{ height: band, backgroundColor: colors.kit, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingHorizontal: sm ? 14 : 18, paddingBottom: sm ? 6 : 10 }}>
          {/* faint centre circle */}
          <Svg width={band * 1.2} height={band * 1.2} style={{ position: "absolute", right: -band * 0.45, top: -band * 0.1 }}>
            <Circle cx={band * 0.6} cy={band * 0.6} r={band * 0.5} stroke="rgba(255,255,255,0.18)" strokeWidth={2} fill="none" />
          </Svg>
          <Svg width={ageSize * 1.7} height={ageSize * 0.86}>
            <SvgText
              x={0}
              y={ageSize * 0.8}
              fontFamily={fonts.displayBlack}
              fontSize={ageSize}
              fill="none"
              stroke="rgba(255,255,255,0.92)"
              strokeWidth={2}
            >
              {ageGroup(a.birth_year)}
            </SvgText>
          </Svg>
          <View style={{ alignItems: "flex-end", marginBottom: 4 }}>
            <Text style={{ fontFamily: fonts.semi, fontSize: 12, color: "rgba(255,255,255,0.85)" }}>{shortLevel(a.level)}</Text>
            <Text style={{ fontFamily: fonts.displayBlack, fontSize: sm ? 16 : 20, color: "#fff" }}>{a.birth_year}</Text>
          </View>
        </View>
        <View style={{ paddingHorizontal: sm ? 14 : 18, paddingVertical: sm ? 10 : 14, gap: sm ? 8 : 10 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: sm ? 28 : 38, lineHeight: sm ? 30 : 40, color: colors.ink }} numberOfLines={1}>
            {a.first_name} {a.last_initial}.
          </Text>
          {a.positions.length > 0 && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {a.positions.map((p) => <PositionBox key={p} p={p} size={sm ? "sm" : "md"} />)}
            </View>
          )}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            {a.town ? <MapPin size={14} color={colors.inkSoft} /> : null}
            <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft }}>
              {[a.town, GENDER_LABEL[a.gender]].filter(Boolean).join(" · ")}
            </Text>
          </View>
        </View>
        {a.looking_for_team && (
          <View style={{ backgroundColor: colors.yellow, paddingHorizontal: sm ? 14 : 18, paddingVertical: sm ? 6 : 8 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: sm ? 12 : 14, color: colors.ink }}>Looking for a team</Text>
          </View>
        )}
      </View>
    </LinearGradient>
  );
}
