import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { s } from "@/components/ui";
import { ageGroup, colors, fonts, GENDER_LABEL, OPENING_KIND_LABEL, shortLevel } from "@/lib/constants";

export type FixtureOpening = {
  id: string; kind: string; positions: string[]; event_date?: string | null;
  team: { id: string; club_name: string; team_name: string; birth_year: number; gender: string; level: string; town: string; league?: string | null };
};

const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

/** One line on the fixture board: age-group block, team, what's open. */
export default function FixtureRow({ o, first }: { o: FixtureOpening; first?: boolean }) {
  const t = o.team;
  return (
    <Pressable
      onPress={() => router.push(`/team/${t.id}`)}
      accessibilityRole="link"
      accessibilityLabel={`${OPENING_KIND_LABEL[o.kind]}: ${t.club_name} ${t.team_name}, ${ageGroup(t.birth_year)}`}
      style={({ pressed }) => [{ flexDirection: "row", gap: 14, padding: 14, backgroundColor: pressed ? colors.field : colors.paper }, !first && s.row]}
    >
      <View style={{ width: 62, borderRadius: 12, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center", paddingVertical: 8 }}>
        <Text style={{ fontFamily: fonts.displayBlack, fontSize: 26, lineHeight: 26, color: "#fff" }}>{ageGroup(t.birth_year)}</Text>
        <Text style={{ fontFamily: fonts.semi, fontSize: 10, color: "rgba(255,255,255,0.7)", marginTop: 2 }}>{GENDER_LABEL[t.gender]} {t.birth_year}</Text>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <Text style={[s.bold, { flex: 1, fontSize: 16 }]} numberOfLines={2}>{t.club_name} {t.team_name}</Text>
          <View style={{ backgroundColor: colors.yellow, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: colors.ink }}>{OPENING_KIND_LABEL[o.kind]}</Text>
          </View>
        </View>
        <Text style={[s.muted, { fontSize: 14 }]} numberOfLines={1}>
          {shortLevel(t.level)} · {t.town}{t.league ? ` · ${t.league}` : ""}
        </Text>
        {(o.positions.length > 0 || o.event_date) && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4, alignItems: "center" }}>
            {o.positions.map((p) => (
              <View key={p} style={{ backgroundColor: colors.field, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 }}>
                <Text style={{ fontFamily: fonts.semi, fontSize: 12, color: colors.ink }}>{p}</Text>
              </View>
            ))}
            {o.event_date ? <Text style={{ fontFamily: fonts.semi, fontSize: 12, color: colors.inkSoft }}>{shortDate(o.event_date)}</Text> : null}
          </View>
        )}
      </View>
    </Pressable>
  );
}
