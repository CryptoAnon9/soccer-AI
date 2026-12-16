import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Switch, Text, View } from "react-native";
import { Button, Chip, ChipRow, Choice, Field, Muted, Screen, s } from "@/components/ui";
import { colors, GENDER_LABEL, GENDERS, LEVELS, POSITIONS, shortLevel } from "@/lib/constants";
import { friendlyError, supabase } from "@/lib/supabase";
import GradYearChoice, { gradYearPatch } from "@/components/GradYearChoice";

export default function EditAthlete() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const thisYear = new Date().getFullYear();
  const [ready, setReady] = useState(false);
  const [first, setFirst] = useState("");
  const [initial, setInitial] = useState("");
  const [birthYear, setBirthYear] = useState(thisYear - 10);
  const [gender, setGender] = useState("boys");
  const [level, setLevel] = useState("rec");
  const [positions, setPositions] = useState<string[]>([]);
  const [town, setTown] = useState("");
  const [bio, setBio] = useState("");
  const [looking, setLooking] = useState(false);
  const [gradYear, setGradYear] = useState(0);
  const [prevGrad, setPrevGrad] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from("athletes").select("*").eq("id", id).maybeSingle().then(({ data: a }) => {
      if (!a) return;
      setFirst(a.first_name); setInitial(a.last_initial); setBirthYear(a.birth_year); setGender(a.gender); setLevel(a.level);
      setPositions(a.positions); setTown(a.town ?? ""); setBio(a.bio ?? ""); setLooking(a.looking_for_team); setGradYear(a.grad_year ?? 0); setPrevGrad(a.grad_year ?? 0); setReady(true);
    });
  }, [id]);

  async function save() {
    setBusy(true);
    const { error } = await supabase.from("athletes").update({
      first_name: first.trim(), last_initial: initial.trim().slice(0, 1).toUpperCase(), birth_year: birthYear, gender, level, positions,
      town: town.trim() || null, bio: bio.trim() || null, looking_for_team: looking,
      ...gradYearPatch(gradYear, prevGrad),
    }).eq("id", id);
    setBusy(false);
    if (error) return Alert.alert("Couldn't save", friendlyError(error, "Check the details and try again."));
    router.back();
  }

  if (!ready) return <Screen><Muted>Loading…</Muted></Screen>;
  return (
    <Screen edges={[]}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 3 }}><Field label="First name" value={first} onChangeText={setFirst} maxLength={30} /></View>
        <View style={{ flex: 1 }}><Field label="Last initial" value={initial} onChangeText={setInitial} maxLength={1} autoCapitalize="characters" /></View>
      </View>
      <Choice<number> label="Birth year" value={birthYear} onChange={setBirthYear} options={Array.from({ length: 18 }, (_, i) => thisYear - 3 - i).map((y) => ({ value: y, label: String(y) }))} />
      <Choice label="Plays on" value={gender} onChange={setGender} options={GENDERS.map((g) => ({ value: g, label: `${GENDER_LABEL[g]} teams` }))} />
      <GradYearChoice value={gradYear} onChange={setGradYear} />
      <Choice label="Current level" value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l, label: shortLevel(l) }))} />
      <View style={{ gap: 8 }}>
        <Text style={s.label}>Positions</Text>
        <ChipRow>{POSITIONS.map((p) => <Chip key={p} label={p} selected={positions.includes(p)} onPress={() => setPositions((ps) => (ps.includes(p) ? ps.filter((x) => x !== p) : [...ps, p]))} />)}</ChipRow>
      </View>
      <Field label="Town" value={town} onChangeText={setTown} />
      <Field label="Short bio" value={bio} onChangeText={setBio} multiline maxLength={500} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Switch value={looking} onValueChange={setLooking} trackColor={{ true: colors.kit }} />
        <Text style={s.body}>Looking for a team right now</Text>
      </View>
      <Button title="Save changes" onPress={save} loading={busy} disabled={!first.trim() || !initial.trim()} />
    </Screen>
  );
}
