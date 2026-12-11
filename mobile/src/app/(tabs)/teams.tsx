import { router, useFocusEffect } from "expo-router";
import { Sparkles } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import FixtureRow, { type FixtureOpening } from "@/components/FixtureRow";
import { Choice, Field, Muted, Panel, Screen, Title, s } from "@/components/ui";
import { ageGroup, colors, GENDER_LABEL, GENDERS, LEVELS, shortLevel } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

export default function Teams() {
  const thisYear = new Date().getFullYear();
  const [birthYear, setBirthYear] = useState<number>(0);
  const [gender, setGender] = useState<string>("");
  const [level, setLevel] = useState<string>("");
  const [town, setTown] = useState("");
  const [rows, setRows] = useState<FixtureOpening[]>([]);
  const [loading, setLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("openings")
      .select("id, kind, positions, details, event_date, team:teams!inner(id, club_name, team_name, birth_year, gender, level, town, league)")
      .eq("is_open", true)
      .order("created_at", { ascending: false })
      .limit(50);
    if (birthYear) q = q.eq("team.birth_year", birthYear);
    if (gender) q = q.eq("team.gender", gender);
    if (level) q = q.eq("team.level", level);
    if (town.trim()) q = q.ilike("team.town", `%${town.trim()}%`);
    const { data } = await q;
    setRows((data ?? []) as unknown as FixtureOpening[]);
    setLoading(false);
  }, [birthYear, gender, level, town]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  const active = [birthYear && `${birthYear}`, gender && GENDER_LABEL[gender], level && shortLevel(level), town.trim()].filter(Boolean);

  return (
    <Screen>
      <Title>Find a team</Title>
      <Muted>Open roster spots, tryouts and guest-player calls from local clubs.</Muted>

      <Field placeholder="Search by town" value={town} onChangeText={setTown} onSubmitEditing={load} returnKeyType="search" />
      <Pressable onPress={() => setShowFilters((v) => !v)} accessibilityRole="button">
        <Text style={[s.semi, { color: colors.kit, fontSize: 15 }]}>
          {showFilters ? "Hide filters" : active.length ? `Filters: ${active.join(", ")}` : "Filter by age, team and level"}
        </Text>
      </Pressable>
      {showFilters && (
        <View style={{ gap: 14 }}>
          <Choice<number>
            label="Birth year"
            value={birthYear}
            onChange={setBirthYear}
            options={[{ value: 0, label: "Any" }, ...Array.from({ length: 14 }, (_, i) => thisYear - 5 - i).map((y) => ({ value: y, label: `${y} · ${ageGroup(y)}` }))]}
          />
          <Choice label="Team" value={gender} onChange={setGender} options={[{ value: "", label: "Any" }, ...GENDERS.map((g) => ({ value: g, label: GENDER_LABEL[g] }))]} />
          <Choice label="Level" value={level} onChange={setLevel} options={[{ value: "", label: "Any" }, ...LEVELS.map((l) => ({ value: l, label: shortLevel(l) }))]} />
        </View>
      )}

      <Pressable onPress={() => router.push("/match")} style={({ pressed }) => [{ flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: colors.kitWash, borderRadius: 18, padding: 14, opacity: pressed ? 0.85 : 1 }]}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.kit, alignItems: "center", justifyContent: "center" }}>
          <Sparkles size={20} color="#fff" />
        </View>
        <Text style={[s.body, { flex: 1, fontSize: 15 }]}><Text style={s.bold}>Not sure what fits?</Text> Describe your player and AI Match ranks these spots with reasons.</Text>
      </Pressable>

      <Muted style={{ fontSize: 14 }}>{loading ? "Loading…" : `${rows.length} open ${rows.length === 1 ? "spot" : "spots"}`}</Muted>
      {!loading && rows.length === 0 ? (
        <Panel style={{ padding: 28, alignItems: "center", gap: 6 }}>
          <Text style={s.heading}>Nothing matches yet</Text>
          <Muted style={{ textAlign: "center" }}>{active.length ? "Try a wider age range or clear the town." : "Coaches haven't posted openings yet."}</Muted>
        </Panel>
      ) : rows.length > 0 ? (
        <Panel>{rows.map((o, i) => <FixtureRow key={o.id} o={o} first={i === 0} />)}</Panel>
      ) : null}
    </Screen>
  );
}
