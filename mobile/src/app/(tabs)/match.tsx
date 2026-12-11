import { router, useFocusEffect } from "expo-router";
import { AlertTriangle, Check, Sparkles } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Choice, Field, Heading, Muted, Notice, Panel, Screen, Title, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { athleteName, colors, fonts } from "@/lib/constants";
import { api, supabase } from "@/lib/supabase";

type Match = { opening_id: string; team_id: string; team: string; age_group: string; score: number; reasons: string[]; watch_out?: string };

function Header() {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: colors.kit, alignItems: "center", justifyContent: "center" }}>
        <Sparkles size={24} color="#fff" />
      </View>
      <Title>AI Match</Title>
      <Muted>Tell us what matters: drive time, budget, practice nights, playing time or the toughest competition. We rank the open spots and explain why.</Muted>
    </View>
  );
}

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
        <Header />
        <Button title="Create a free account to use AI Match" onPress={() => router.push("/sign-in")} />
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
      <Header />
      {athletes.length > 1 && <Choice label="Player" value={athleteId} onChange={setAthleteId} options={athletes.map((a) => ({ value: a.id, label: athleteName(a) }))} />}
      <Field
        label="What are you looking for?"
        value={text}
        onChangeText={setText}
        multiline
        maxLength={2000}
        placeholder="She played rec this year and is ready for travel. We're in Huntington, 25 minutes max, about $2,000. Mondays don't work. Real playing time matters more than the top team."
      />
      <Button title={busy ? "Ranking teams…" : "Find the best fits"} onPress={run} loading={busy} />
      <Muted style={{ fontSize: 13 }}>Suggestions can be wrong. Always talk to the coach.</Muted>

      {result?.error && <Notice tone="red">{result.error}</Notice>}
      {result?.note && <Notice>{result.note}</Notice>}
      {result?.matches && result.matches.length > 0 && (
        <View style={{ gap: 10, marginTop: 8 }}>
          <Heading>Best fits</Heading>
          {result.advice ? <Text style={s.body}>{result.advice}</Text> : null}
          <Panel>
            {result.matches.map((m, i) => (
              <Pressable key={m.opening_id} onPress={() => router.push(`/team/${m.team_id}`)} style={({ pressed }) => [{ flexDirection: "row", gap: 14, padding: 14, backgroundColor: pressed ? colors.field : colors.paper }, i > 0 && s.row]}>
                <View style={{ width: 62, borderRadius: 12, backgroundColor: colors.kit, alignItems: "center", justifyContent: "center", paddingVertical: 8 }}>
                  <Text style={{ fontFamily: fonts.displayBlack, fontSize: 30, lineHeight: 30, color: "#fff" }}>{m.score}</Text>
                  <Text style={{ fontFamily: fonts.semi, fontSize: 10, color: "rgba(255,255,255,0.8)" }}>fit score</Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[s.bold, { fontSize: 16 }]}>{m.team}</Text>
                  <Muted style={{ fontSize: 14 }}>{m.age_group}</Muted>
                  {m.reasons.map((r, k) => (
                    <View key={k} style={{ flexDirection: "row", gap: 6 }}>
                      <Check size={16} color={colors.kit} style={{ marginTop: 3 }} />
                      <Text style={[s.body, { flex: 1, fontSize: 14, lineHeight: 20 }]}>{r}</Text>
                    </View>
                  ))}
                  {m.watch_out ? (
                    <View style={{ flexDirection: "row", gap: 6, backgroundColor: colors.yellowWash, borderRadius: 8, padding: 8 }}>
                      <AlertTriangle size={16} color={colors.ink} style={{ marginTop: 2 }} />
                      <Text style={[s.body, { flex: 1, fontSize: 14, lineHeight: 20 }]}>{m.watch_out}</Text>
                    </View>
                  ) : null}
                </View>
              </Pressable>
            ))}
          </Panel>
        </View>
      )}
    </Screen>
  );
}
