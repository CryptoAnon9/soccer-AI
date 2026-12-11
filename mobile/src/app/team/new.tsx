import { router } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { Button, Choice, Field, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { GENDERS, LEVEL_LABEL, LEVELS } from "@/lib/constants";
import { friendlyError, supabase } from "@/lib/supabase";

export default function NewTeam() {
  const { session, profile } = useAuth();
  const thisYear = new Date().getFullYear();
  const [f, setF] = useState({ club_name: "", team_name: "", league: "", town: profile?.town ?? "", practice_schedule: "", annual_cost: "", description: "" });
  const [birthYear, setBirthYear] = useState(thisYear - 10);
  const [gender, setGender] = useState<string>("boys");
  const [level, setLevel] = useState<string>("travel");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  async function save() {
    if (!session) return;
    setBusy(true);
    const { data, error } = await supabase.from("teams").insert({
      coach_id: session.user.id, birth_year: birthYear, gender, level,
      club_name: f.club_name.trim(), team_name: f.team_name.trim(), town: f.town.trim(),
      league: f.league.trim() || null, practice_schedule: f.practice_schedule.trim() || null,
      annual_cost: f.annual_cost.trim() || null, description: f.description.trim() || null,
    }).select("id").single();
    setBusy(false);
    if (error) return Alert.alert("Couldn't save", friendlyError(error, "Check the details and try again."));
    router.replace(`/team/${data.id}`);
  }

  return (
    <Screen>
      <Field label="Club" value={f.club_name} onChangeText={set("club_name")} placeholder="South Huntington SC" />
      <Field label="Team name" value={f.team_name} onChangeText={set("team_name")} placeholder="2014 Boys Blue" />
      <Choice<number> label="Birth year" value={birthYear} onChange={setBirthYear}
        options={Array.from({ length: 16 }, (_, i) => thisYear - 4 - i).map((y) => ({ value: y, label: String(y) }))} />
      <Choice label="Boys / girls" value={gender} onChange={setGender} options={GENDERS.map((g) => ({ value: g, label: g }))} />
      <Choice label="Level" value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))} />
      <Field label="League" value={f.league} onChangeText={set("league")} placeholder="LIJSL" />
      <Field label="Town" value={f.town} onChangeText={set("town")} />
      <Field label="Practice schedule" value={f.practice_schedule} onChangeText={set("practice_schedule")} placeholder="Tue/Thu 6–7:30pm" />
      <Field label="Annual cost" value={f.annual_cost} onChangeText={set("annual_cost")} placeholder="$1,800 incl. uniform" />
      <Field label="About the team" value={f.description} onChangeText={set("description")} multiline maxLength={2000} placeholder="Coaching style, playing-time philosophy, tournaments…" />
      <Button title="Create team" onPress={save} loading={busy} disabled={!f.club_name.trim() || !f.team_name.trim() || !f.town.trim()} />
    </Screen>
  );
}
