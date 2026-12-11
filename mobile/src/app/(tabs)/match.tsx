import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Card, Choice, Field, Muted, Screen, Title, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { athleteName, colors } from "@/lib/constants";
import { api, supabase } from "@/lib/supabase";

type Match = { opening_id: string; team_id: string; team: string; age_group: string; score: number; reasons: string[]; watch_out?: string };

export default function MatchTab() {
  const { session } = useAuth();
  const [athletes, setAthletes] = useState<{ id: string; first_name: string; last_initial: string }[]>([]);
  const [athleteId, setAthleteId] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ matches?: Match[]; advice?: string | null; note?: string; error?: string } | null>(null);

  useFocusEffect(useCallback(() => {
    if (!session) return;
    supabase.from("athletes").select("id, first_name, last_initial").eq("owner_id", session.user.id).then(({ data }) => {
      setAthletes(data ?? []);
      if (data?.length) setAthleteId((c) => c || data[0].id);
    });
  }, [session]));

  if (!session) {
    return (
      <Screen>
        <Title>✨ AI Match</Title>
        <Muted>Sign in and add your player to get ranked team matches with reasons.</Muted>
        <Button title="Sign in" onPress={() => router.push("/sign-in")} />
      </Screen>
    );
  }

  async function run() {
    setBusy(true);
    setResult(null);
    setResult(await api("/api/match", { athleteId: athleteId || undefined, description: text }));
    setBusy(false);
  }

  return (
    <Screen>
      <Title>✨ AI Match</Title>
      <Muted>Tell us what matters: drive time, budget, practice nights, playing time vs. the toughest competition.</Muted>
      {athletes.length > 0 && <Choice label="Player" value={athleteId} onChange={setAthleteId} options={athletes.map((a) => ({ value: a.id, label: athleteName(a) }))} />}
      <Field
        value={text}
        onChangeText={setText}
        multiline
        maxLength={2000}
        placeholder="She played rec this year and is ready for travel. We're in Huntington, 25 min max drive, about $2k budget, no Mondays. Wants real playing time."
      />
      <Button title="Find my best fits" onPress={run} loading={busy} />
      <Muted>AI suggestions can be wrong. Always talk to the coach.</Muted>
      {result?.error && <Card><Text style={{ color: colors.danger }}>{result.error}</Text></Card>}
      {result?.note && <Card><Text style={s.body}>{result.note}</Text></Card>}
      {result?.advice && <Card style={{ backgroundColor: "#f0fdf4" }}><Text style={s.body}>{result.advice}</Text></Card>}
      {result?.matches?.map((m) => (
        <Pressable key={m.opening_id} onPress={() => router.push(`/team/${m.team_id}`)}>
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={[s.bold, { flex: 1 }]}>{m.team}</Text>
              <Text style={{ color: "#fff", backgroundColor: colors.pitch, borderRadius: 999, paddingHorizontal: 8, overflow: "hidden", fontWeight: "700" }}>{m.score}% fit</Text>
            </View>
            <Muted>{m.age_group}</Muted>
            {m.reasons.map((r, i) => <Text key={i} style={s.body}>• {r}</Text>)}
            {m.watch_out ? <Text style={{ color: colors.amberInk }}>⚠️ {m.watch_out}</Text> : null}
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
