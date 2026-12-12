import { router, useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { AlertTriangle, ArrowUpRight, Check, Globe, Megaphone, Sparkles } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Choice, Field, Heading, Muted, Notice, Panel, Screen, Title, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { athleteName, colors, fonts } from "@/lib/constants";
import { api, supabase } from "@/lib/supabase";

type Match = {
  source: "pitchside" | "web"; key: string; score: number; club: string; team?: string; age_group?: string; team_id?: string;
  url?: string; domain?: string; reasons: string[]; watch_out?: string; next_step?: string;
};

function Header() {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: colors.kit, alignItems: "center", justifyContent: "center" }}>
        <Sparkles size={24} color="#fff" />
      </View>
      <Title>AI Match</Title>
      <Muted>Tell us what matters: drive time, budget, practice nights, playing time or the toughest competition. We search clubs and tryouts near you, plus spots on Pitchside, and explain the best fits.</Muted>
    </View>
  );
}

export default function MatchTab() {
  const { session, profile } = useAuth();
  const [athletes, setAthletes] = useState<{ id: string; first_name: string; last_initial: string; town: string | null }[]>([]);
  const [town, setTown] = useState("");
  const [athleteId, setAthleteId] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [requested, setRequested] = useState<Record<string, boolean>>({});
  const [result, setResult] = useState<{ matches?: Match[]; advice?: string | null; note?: string; error?: string; town?: string } | null>(null);

  useFocusEffect(useCallback(() => {
    if (!session) return;
    supabase.from("athletes").select("id, first_name, last_initial, town").eq("owner_id", session.user.id).then(({ data }) => {
      setAthletes(data ?? []);
      if (data?.length) setAthleteId((c) => c || data[0].id);
      setTown((t) => t || data?.[0]?.town || profile?.town || "");
    });
  }, [session, profile]));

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
    setResult(await api("/api/match", { athleteId: athleteId || undefined, description: text, town }));
    setBusy(false);
  }

  return (
    <Screen>
      <Header />
      {athletes.length > 1 && <Choice label="Player" value={athleteId} onChange={setAthleteId} options={athletes.map((a) => ({ value: a.id, label: athleteName(a) }))} />}
      <Field label="Search near" value={town} onChangeText={setTown} placeholder="Huntington, NY" />
      <Field
        label="What are you looking for?"
        value={text}
        onChangeText={setText}
        multiline
        maxLength={2000}
        placeholder="She played rec this year and is ready for travel. We're in Huntington, 25 minutes max, about $2,000. Mondays don't work. Real playing time matters more than the top team."
      />
      <Button title="Find the best fits" onPress={run} loading={busy} disabled={!town.trim()} />
      <Muted style={{ fontSize: 13 }}>{busy ? "Searching clubs near you. This takes about 20–40 seconds." : "Suggestions can be wrong. Always confirm with the club."}</Muted>

      {result?.error && <Notice tone="red">{result.error}</Notice>}
      {result?.note && <Notice>{result.note}</Notice>}
      {result?.matches && result.matches.length > 0 && (
        <View style={{ gap: 10, marginTop: 8 }}>
          <Heading>Best fits near {result.town}</Heading>
          {result.advice ? <Text style={s.body}>{result.advice}</Text> : null}
          <Panel>
            {result.matches.map((m, i) => (
              <Pressable key={m.key} onPress={() => (m.source === "web" && m.url ? WebBrowser.openBrowserAsync(m.url) : router.push(`/team/${m.team_id}`))} style={({ pressed }) => [{ flexDirection: "row", gap: 14, padding: 14, backgroundColor: pressed ? colors.field : colors.paper }, i > 0 && s.row]}>
                <View style={{ width: 62, borderRadius: 12, backgroundColor: colors.kit, alignItems: "center", justifyContent: "center", paddingVertical: 8 }}>
                  <Text style={{ fontFamily: fonts.displayBlack, fontSize: 30, lineHeight: 30, color: "#fff" }}>{m.score}</Text>
                  <Text style={{ fontFamily: fonts.semi, fontSize: 10, color: "rgba(255,255,255,0.8)" }}>fit score</Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[s.bold, { fontSize: 16 }]}>{m.club}{m.team ? ` ${m.team}` : ""}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    {m.source === "web" ? <Globe size={13} color={colors.inkSoft} /> : null}
                    <Muted style={{ fontSize: 13 }}>{m.source === "web" ? `From ${m.domain}, not on Pitchside yet` : `On Pitchside${m.age_group ? ` · ${m.age_group}` : ""}`}</Muted>
                  </View>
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
                  {m.next_step ? <Text style={[s.semi, { fontSize: 14 }]}>{m.next_step}</Text> : null}
                  {m.source === "web" ? (
                    <View style={{ gap: 8, marginTop: 2 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <Text style={[s.semi, { color: colors.kit, fontSize: 14 }]}>Visit club site</Text>
                        <ArrowUpRight size={15} color={colors.kit} />
                      </View>
                      {requested[m.key] ? (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Check size={15} color={colors.inkSoft} />
                          <Text style={[s.semi, { color: colors.inkSoft, fontSize: 14 }]}>We&apos;ll invite them to Pitchside</Text>
                        </View>
                      ) : (
                        <Pressable
                          hitSlop={6}
                          onPress={() => {
                            setRequested((r) => ({ ...r, [m.key]: true }));
                            api("/api/club-requests", { club: m.club, url: m.url, town: result?.town });
                          }}
                          style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                        >
                          <Megaphone size={15} color={colors.ink} />
                          <Text style={[s.semi, { fontSize: 14 }]}>Bring this club to Pitchside</Text>
                        </Pressable>
                      )}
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
