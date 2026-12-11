import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Card, Chip, ChipRow, Choice, Field, Muted, Screen, Title, s } from "@/components/ui";
import { ageGroup, colors, GENDERS, LEVEL_LABEL, LEVELS, OPENING_KIND_LABEL } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

 
type Row = any;

export default function Teams() {
  const thisYear = new Date().getFullYear();
  const [birthYear, setBirthYear] = useState<number | 0>(0);
  const [gender, setGender] = useState<string>("");
  const [level, setLevel] = useState<string>("");
  const [town, setTown] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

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
    setRows(data ?? []);
    setLoading(false);
  }, [birthYear, gender, level, town]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <Screen>
      <Title>Find a team</Title>
      <Choice<number>
        label="Birth year"
        value={birthYear}
        onChange={setBirthYear}
        options={[{ value: 0, label: "Any" }, ...Array.from({ length: 14 }, (_, i) => thisYear - 5 - i).map((y) => ({ value: y, label: `${y} (${ageGroup(y)})` }))]}
      />
      <Choice label="Boys / girls" value={gender} onChange={setGender} options={[{ value: "", label: "Any" }, ...GENDERS.map((g) => ({ value: g, label: g }))]} />
      <Choice label="Level" value={level} onChange={setLevel} options={[{ value: "", label: "Any" }, ...LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))]} />
      <Field placeholder="Town" value={town} onChangeText={setTown} onSubmitEditing={load} returnKeyType="search" />

      <Pressable onPress={() => router.push("/match")}>
        <Card style={{ backgroundColor: "#f0fdf4", borderColor: "#bbf7d0" }}>
          <Text style={s.body}>✨ <Text style={s.bold}>Not sure what fits?</Text> Tell AI Match about your player and get ranked teams with reasons.</Text>
        </Card>
      </Pressable>

      {!loading && rows.length === 0 && <Muted style={{ textAlign: "center", marginTop: 20 }}>No open spots match those filters yet.</Muted>}
      {rows.map((o) => (
        <Pressable key={o.id} onPress={() => router.push(`/team/${o.team.id}`)}>
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={s.bold}>{o.team.club_name} · {o.team.team_name}</Text>
                <Muted>{o.team.gender} {ageGroup(o.team.birth_year)} ({o.team.birth_year}) · {o.team.town}{o.team.league ? ` · ${o.team.league}` : ""}</Muted>
              </View>
              <Text style={{ color: colors.pitch, fontWeight: "700" }}>{OPENING_KIND_LABEL[o.kind]}</Text>
            </View>
            <ChipRow>
              <Chip label={LEVEL_LABEL[o.team.level]} />
              {o.positions.map((p: string) => <Chip key={p} label={p} />)}
              {o.event_date && <Chip label={`📅 ${o.event_date}`} />}
            </ChipRow>
            {o.details ? <Text style={s.body} numberOfLines={2}>{o.details}</Text> : null}
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
