import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert } from "react-native";
import { Button, Choice, Field, Muted, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { GENDER_LABEL, GENDERS, LEVELS, shortLevel } from "@/lib/constants";
import { friendlyError, supabase } from "@/lib/supabase";

export default function EditTeam() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const thisYear = new Date().getFullYear();
  const [ready, setReady] = useState(false);
  const [f, setF] = useState({ club_name: "", team_name: "", league: "", town: "", practice_schedule: "", annual_cost: "", description: "" });
  const [birthYear, setBirthYear] = useState(thisYear - 10);
  const [gender, setGender] = useState("boys");
  const [level, setLevel] = useState("travel");
  const [clubId, setClubId] = useState<string>("");
  const [clubs, setClubs] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!session) return;
    Promise.all([
      supabase.from("teams").select("*").eq("id", id).maybeSingle(),
      supabase.from("clubs").select("id, name").eq("owner_id", session.user.id),
      supabase.from("club_members").select("club:clubs(id, name)").eq("user_id", session.user.id).eq("status", "active"),
    ]).then(([{ data: t }, { data: owned }, { data: member }]) => {
      if (!t) return;
      setF({ club_name: t.club_name, team_name: t.team_name, league: t.league ?? "", town: t.town, practice_schedule: t.practice_schedule ?? "", annual_cost: t.annual_cost ?? "", description: t.description ?? "" });
      setBirthYear(t.birth_year); setGender(t.gender); setLevel(t.level); setClubId(t.club_id ?? "");
       
      setClubs([...(owned ?? []), ...((member ?? []).map((m: any) => m.club).filter(Boolean))]);
      setReady(true);
    });
  }, [id, session]);

  async function save() {
    setBusy(true);
    const { error } = await supabase.from("teams").update({
      club_name: f.club_name.trim(), team_name: f.team_name.trim(), birth_year: birthYear, gender, level, town: f.town.trim(),
      league: f.league.trim() || null, practice_schedule: f.practice_schedule.trim() || null, annual_cost: f.annual_cost.trim() || null,
      description: f.description.trim() || null, club_id: clubId || null,
    }).eq("id", id);
    setBusy(false);
    if (error) return Alert.alert("Couldn't save", friendlyError(error, error.message));
    router.back();
  }

  if (!ready) return <Screen><Muted>Loading…</Muted></Screen>;
  return (
    <Screen edges={[]}>
      {clubs.length > 0 && <Choice label="Club page" value={clubId} onChange={setClubId} options={[{ value: "", label: "None" }, ...clubs.map((c) => ({ value: c.id, label: c.name }))]} />}
      <Field label="Club name (shown on the team)" value={f.club_name} onChangeText={set("club_name")} />
      <Field label="Team name" value={f.team_name} onChangeText={set("team_name")} />
      <Choice<number> label="Birth year" value={birthYear} onChange={setBirthYear} options={Array.from({ length: 18 }, (_, i) => thisYear - 3 - i).map((y) => ({ value: y, label: String(y) }))} />
      <Choice label="Team" value={gender} onChange={setGender} options={GENDERS.map((g) => ({ value: g, label: GENDER_LABEL[g] }))} />
      <Choice label="Level" value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l, label: shortLevel(l) }))} />
      <Field label="League" value={f.league} onChangeText={set("league")} />
      <Field label="Town" value={f.town} onChangeText={set("town")} />
      <Field label="Practice schedule" value={f.practice_schedule} onChangeText={set("practice_schedule")} />
      <Field label="Annual cost" value={f.annual_cost} onChangeText={set("annual_cost")} />
      <Field label="About the team" value={f.description} onChangeText={set("description")} multiline maxLength={2000} />
      <Button title="Save changes" onPress={save} loading={busy} disabled={!f.club_name.trim() || !f.team_name.trim() || !f.town.trim()} />
    </Screen>
  );
}
