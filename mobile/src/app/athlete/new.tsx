import { takePendingJoin } from "@/lib/pendingJoin";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Switch, Text, View } from "react-native";
import { Button, Chip, ChipRow, Choice, Field, Muted, Screen, s } from "@/components/ui";
import GradYearChoice, { gradYearPatch } from "@/components/GradYearChoice";
import { useAuth } from "@/lib/auth";
import { colors, GENDERS, LEVEL_LABEL, LEVELS, POSITIONS } from "@/lib/constants";
import { friendlyError, supabase } from "@/lib/supabase";

export default function NewAthlete() {
  const { session, profile } = useAuth();
  const thisYear = new Date().getFullYear();
  const [first, setFirst] = useState("");
  const [initial, setInitial] = useState("");
  const [birthYear, setBirthYear] = useState(thisYear - 10);
  const [gender, setGender] = useState<string>("boys");
  const [level, setLevel] = useState<string>("rec");
  const [positions, setPositions] = useState<string[]>([]);
  const [town, setTown] = useState(profile?.town ?? "");
  const [bio, setBio] = useState("");
  const [looking, setLooking] = useState(false);
  const [gradYear, setGradYear] = useState(0);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!session) return;
    setBusy(true);
    const { data, error } = await supabase.from("athletes").insert({
      owner_id: session.user.id, first_name: first.trim(), last_initial: initial.trim().slice(0, 1).toUpperCase(), birth_year: birthYear,
      gender, level, positions, town: town.trim() || null, bio: bio.trim() || null, looking_for_team: looking,
      ...gradYearPatch(gradYear, 0),
    }).select("id").single();
    setBusy(false);
    if (error) return Alert.alert("Couldn't save", friendlyError(error, "Check the details and try again."));
    // Came from a coach's invite: go back to it to finish joining.
    const pending = takePendingJoin();
    if (pending) return router.replace(`/join/${pending}`);
    // A family's first card: show them what they can do next.
    const { count } = await supabase.from("athletes").select("id", { count: "exact", head: true }).eq("owner_id", session.user.id);
    router.replace(count === 1 ? "/welcome" : `/athlete/${data.id}`);
  }

  return (
    <Screen>
      <Muted>Only first name + last initial are shown publicly. We never ask for full name, school or address.</Muted>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 3 }}><Field label="First name" value={first} onChangeText={setFirst} maxLength={30} /></View>
        <View style={{ flex: 1 }}><Field label="Last initial" value={initial} onChangeText={setInitial} maxLength={1} autoCapitalize="characters" /></View>
      </View>
      <Choice<number> label="Birth year" value={birthYear} onChange={setBirthYear}
        options={Array.from({ length: 16 }, (_, i) => thisYear - 4 - i).map((y) => ({ value: y, label: String(y) }))} />
      <Choice label="Plays on" value={gender} onChange={setGender} options={GENDERS.map((g) => ({ value: g, label: `${g} teams` }))} />
      <GradYearChoice value={gradYear} onChange={setGradYear} />
      <Choice label="Current level" value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))} />
      <View style={{ gap: 4 }}>
        <Text style={s.bold}>Positions</Text>
        <ChipRow>
          {POSITIONS.map((p) => (
            <Chip key={p} label={p} selected={positions.includes(p)} onPress={() => setPositions((ps) => (ps.includes(p) ? ps.filter((x) => x !== p) : [...ps, p]))} />
          ))}
        </ChipRow>
      </View>
      <Field label="Town" value={town} onChangeText={setTown} />
      <Field label="Short bio" value={bio} onChangeText={setBio} multiline maxLength={500} placeholder="Left-footed winger, loves 1v1s…" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Switch value={looking} onValueChange={setLooking} trackColor={{ true: colors.kit }} />
        <Text style={s.body}>Looking for a team right now</Text>
      </View>
      <Button title="Save player" onPress={save} loading={busy} disabled={!first.trim() || !initial.trim()} />
    </Screen>
  );
}
