import { router } from "expo-router";
import { Search as SearchIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Heading, Muted, Panel, s } from "@/components/ui";
import { ageGroup, athleteName, colors, fonts, GENDER_LABEL, shortLevel } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

 
type Any = any;

export default function Search() {
  const [q, setQ] = useState("");
  const [players, setPlayers] = useState<Any[]>([]);
  const [teams, setTeams] = useState<Any[]>([]);

  useEffect(() => {
    const term = q.replace(/[,()%*\\]/g, " ").trim().slice(0, 60);
    if (term.length < 2) return;
    const t = setTimeout(async () => {
      const like = `%${term}%`;
      const [p, tm] = await Promise.all([
        supabase.from("athletes").select("id, first_name, last_initial, birth_year, gender, level, town").or(`first_name.ilike.${like},town.ilike.${like}`).limit(20),
        supabase.from("teams").select("id, club_name, team_name, birth_year, gender, level, town").or(`club_name.ilike.${like},team_name.ilike.${like},town.ilike.${like},league.ilike.${like}`).limit(20),
      ]);
      setPlayers(p.data ?? []);
      setTeams(tm.data ?? []);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const short = q.trim().length < 2;

  return (
    <ScrollView style={{ backgroundColor: colors.field }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.paper, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line, paddingHorizontal: 16 }}>
        <SearchIcon size={18} color={colors.inkSoft} />
        <TextInput autoFocus value={q} onChangeText={setQ} placeholder="Players, teams, clubs or towns" placeholderTextColor="#8b94a5" returnKeyType="search"
          style={{ flex: 1, paddingVertical: 13, fontFamily: fonts.body, fontSize: 16, color: colors.ink }} />
      </View>
      {!short && teams.length === 0 && players.length === 0 && <Muted>No players or teams match “{q.trim()}”. Try a town or club name.</Muted>}
      {!short && teams.length > 0 && (
        <>
          <Heading>Teams</Heading>
          <Panel>
            {teams.map((t, i) => (
              <Pressable key={t.id} onPress={() => router.push(`/team/${t.id}`)} style={[{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }, i > 0 && s.row]}>
                <View style={{ width: 52, borderRadius: 10, backgroundColor: colors.ink, alignItems: "center", paddingVertical: 5 }}>
                  <Text style={{ fontFamily: fonts.displayBlack, fontSize: 20, color: "#fff" }}>{ageGroup(t.birth_year)}</Text>
                  <Text style={{ fontFamily: fonts.semi, fontSize: 10, color: "rgba(255,255,255,0.7)" }}>{GENDER_LABEL[t.gender]}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.bold, { fontSize: 16 }]}>{t.club_name} {t.team_name}</Text>
                  <Muted style={{ fontSize: 14 }}>{shortLevel(t.level)} · {t.town}</Muted>
                </View>
              </Pressable>
            ))}
          </Panel>
        </>
      )}
      {!short && players.length > 0 && (
        <>
          <Heading>Players</Heading>
          <Panel>
            {players.map((a, i) => (
              <Pressable key={a.id} onPress={() => router.push(`/athlete/${a.id}`)} style={[{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }, i > 0 && s.row]}>
                <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.kit, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontFamily: fonts.displayBlack, fontSize: 18, color: "#fff" }}>{ageGroup(a.birth_year)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.bold, { fontSize: 16 }]}>{athleteName(a)}</Text>
                  <Muted style={{ fontSize: 14 }}>{GENDER_LABEL[a.gender]} · {shortLevel(a.level)}{a.town ? ` · ${a.town}` : ""}</Muted>
                </View>
              </Pressable>
            ))}
          </Panel>
        </>
      )}
    </ScrollView>
  );
}
