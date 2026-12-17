import { router } from "expo-router";
import { BadgeCheck, GraduationCap, MessageCircle } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import Avatar from "@/components/Avatar";
import { Choice, Field, Muted, Notice, Panel, Press, Screen, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { colors, fonts } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

type Coach = { id: string; display_name: string; college_school: string; college_division: string };
type Team = { id: string; coach_id: string; team_name: string; gender: string };
const G: Record<string, string> = { boys: "Men's", girls: "Women's", coed: "Coed" };

/** Approved college coaches, by school. Players and parents can message them (parent always included for players). */
export default function Colleges() {
  const { session, profile } = useAuth();
  const [div, setDiv] = useState("");
  const [gender, setGender] = useState("");
  const [q, setQ] = useState("");
  const [coaches, setCoaches] = useState<Coach[] | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [missing, setMissing] = useState(false);
  const [needsParent, setNeedsParent] = useState(false);

  const load = useCallback(async () => {
    let query = supabase.from("profiles").select("id, display_name, college_school, college_division").eq("college_verified", true).eq("banned", false);
    if (div) query = query.eq("college_division", div);
    if (q.trim()) query = query.ilike("college_school", `%${q.trim().replace(/[%_]/g, "")}%`);
    const { data, error } = await query.order("college_school").limit(300);
    setMissing(!!error);
    const cs = (data ?? []) as Coach[];
    const { data: t } = cs.length ? await supabase.from("teams").select("id, coach_id, team_name, gender").in("coach_id", cs.map((c) => c.id)) : { data: [] };
    setTeams((t ?? []) as Team[]);
    setCoaches(cs);
  }, [div, q]);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [div]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (profile?.role !== "player") return;
    supabase.rpc("my_guardian_links").then(({ data }) => setNeedsParent(!((data ?? []) as { status: string }[]).some((l) => l.status === "accepted")));
  }, [profile?.role]);

  const shownTeams = gender ? teams.filter((t) => t.gender === gender || t.gender === "coed") : teams;
  const schools = new Map<string, { division: string; coaches: Coach[]; teams: Team[] }>();
  for (const c of coaches ?? []) {
    const ct = shownTeams.filter((t) => t.coach_id === c.id);
    if (gender && !ct.length) continue;
    const e = schools.get(c.college_school) ?? { division: c.college_division, coaches: [], teams: [] };
    e.coaches.push(c);
    e.teams.push(...ct);
    schools.set(c.college_school, e);
  }
  const canMessage = !!session && (profile?.role === "parent" || profile?.role === "player");

  return (
    <Screen edges={[]}>
      <Muted>College coaches verified on Pitchside. Players can message them directly; a linked parent is always included.</Muted>
      {profile?.role === "player" && (
        <Notice>{needsParent ? "Link a parent in Settings first. " : ""}NCAA: you can write anytime, but D1 and D2 coaches can only reply from June 15 after your sophomore year.</Notice>
      )}
      <Field placeholder="Search schools" value={q} onChangeText={setQ} onSubmitEditing={load} returnKeyType="search" />
      <Choice label="Division" value={div} onChange={setDiv} options={[{ value: "", label: "All" }, ...["D1", "D2", "D3", "NAIA", "JUCO"].map((d) => ({ value: d, label: d }))]} />
      <Choice label="Program" value={gender} onChange={setGender} options={[{ value: "", label: "All" }, { value: "girls", label: "Women's" }, { value: "boys", label: "Men's" }]} />

      {coaches === null ? (
        <ActivityIndicator color={colors.ink} style={{ marginTop: 20 }} />
      ) : missing ? (
        <Notice>College programs switch on once the latest database update is run.</Notice>
      ) : schools.size === 0 ? (
        <Panel style={{ padding: 24, alignItems: "center", gap: 6 }}>
          <GraduationCap size={32} color={colors.inkSoft} />
          <Text style={[s.bold, { fontSize: 16, textAlign: "center" }]}>{q || div || gender ? "No programs match" : "No college coaches have joined yet"}</Text>
        </Panel>
      ) : (
        [...schools.entries()].map(([school, e]) => (
          <Panel key={school} style={{ padding: 16, gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <Text style={[s.bold, { flex: 1, fontSize: 19 }]}>{school}</Text>
              <View style={{ backgroundColor: colors.ink, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}><Text style={{ color: "#fff", fontFamily: fonts.bold, fontSize: 12 }}>{e.division}</Text></View>
            </View>
            {e.teams.length > 0 && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {e.teams.map((t) => (
                  <Press key={t.id} onPress={() => router.push(`/team/${t.id}`)} style={{ backgroundColor: colors.field, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                    <Text style={s.semi}>{t.team_name} · {G[t.gender] ?? t.gender}</Text>
                  </Press>
                ))}
              </View>
            )}
            {e.coaches.map((c) => (
              <View key={c.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Avatar name={c.display_name} coach size={38} />
                <Text numberOfLines={1} style={[s.semi, { flex: 1 }]}>{c.display_name} </Text>
                <BadgeCheck size={14} color={colors.ink} />
                {canMessage && c.id !== session?.user.id && (
                  <Press onPress={() => router.push(needsParent ? "/settings" : `/messages/new?to=${c.id}${e.teams.find((t) => t.coach_id === c.id) ? `&team=${e.teams.find((t) => t.coach_id === c.id)!.id}` : ""}`)}
                    style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: needsParent ? colors.field : colors.ink, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}>
                    {!needsParent && <MessageCircle size={14} color="#fff" />}
                    <Text style={{ fontFamily: fonts.semi, color: needsParent ? colors.ink : "#fff" }}>{needsParent ? "Link a parent" : "Message"}</Text>
                  </Press>
                )}
              </View>
            ))}
          </Panel>
        ))
      )}
    </Screen>
  );
}
