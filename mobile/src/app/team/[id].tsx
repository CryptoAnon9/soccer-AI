import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Button, Card, Chip, ChipRow, Choice, Field, Muted, Screen, Title, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { ageGroup, athleteName, colors, LEVEL_LABEL, OPENING_KIND_LABEL, POSITIONS } from "@/lib/constants";
import { blockUser, reportContent } from "@/lib/safety";
import { friendlyError, supabase } from "@/lib/supabase";

 
type Any = any;

function InterestForm({ openingId, athletes, onSent }: { openingId: string; athletes: Any[]; onSent: () => void }) {
  const { session } = useAuth();
  const [athleteId, setAthleteId] = useState(athletes[0]?.id ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    const { error } = await supabase.from("interests").insert({ opening_id: openingId, athlete_id: athleteId, sender_id: session!.user.id, note: note.trim() || null });
    setBusy(false);
    if (error && !error.message.includes("duplicate")) return Alert.alert("Couldn't send", friendlyError(error));
    onSent();
  }
  return (
    <View style={{ gap: 8, borderTopWidth: 1, borderColor: colors.line, paddingTop: 8 }}>
      {athletes.length > 1 && <Choice value={athleteId} onChange={setAthleteId} options={athletes.map((a) => ({ value: a.id, label: athleteName(a) }))} />}
      <Field value={note} onChangeText={setNote} placeholder="Quick note to the coach (optional)" maxLength={1000} multiline />
      <Button title="I'm interested" onPress={send} loading={busy} />
      <Muted>The coach will also be able to see this player&apos;s private clips.</Muted>
    </View>
  );
}

function Reply({ interest, onDone }: { interest: Any; onDone: () => void }) {
  const [reply, setReply] = useState(interest.coach_reply ?? "");
  async function save(status: "invited" | "declined") {
    const { error } = await supabase.from("interests").update({ status, coach_reply: reply.trim() || null }).eq("id", interest.id);
    if (error) return Alert.alert("Couldn't save", friendlyError(error));
    onDone();
  }
  return (
    <View style={{ gap: 6, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 10 }}>
      <Pressable onPress={() => router.push(`/athlete/${interest.athlete.id}`)}>
        <Text style={[s.bold, { textDecorationLine: "underline" }]}>{athleteName(interest.athlete)}</Text>
      </Pressable>
      <Muted>{ageGroup(interest.athlete.birth_year)} · {LEVEL_LABEL[interest.athlete.level]} · {interest.athlete.positions.join(", ")} · from {interest.sender?.display_name}</Muted>
      {interest.note ? <Text style={s.body}>“{interest.note}”</Text> : null}
      <Field value={reply} onChangeText={setReply} placeholder="Reply to the family (tryout time, next steps…)" multiline maxLength={1000} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button title="Invite" onPress={() => save("invited")} style={{ flex: 1 }} />
        <Button title="Decline" variant="ghost" onPress={() => save("declined")} style={{ flex: 1 }} />
      </View>
      <Muted>Status: {interest.status}</Muted>
    </View>
  );
}

function NewOpening({ teamId, onDone }: { teamId: string; onDone: () => void }) {
  const [kind, setKind] = useState("roster");
  const [positions, setPositions] = useState<string[]>([]);
  const [details, setDetails] = useState("");
  const [date, setDate] = useState("");
  async function save() {
    const event_date = /^\d{4}-\d{2}-\d{2}$/.test(date.trim()) ? date.trim() : null;
    const { error } = await supabase.from("openings").insert({ team_id: teamId, kind, positions, details: details.trim() || null, event_date });
    if (error) return Alert.alert("Couldn't post", friendlyError(error));
    setDetails(""); setPositions([]); setDate("");
    onDone();
  }
  return (
    <Card>
      <Text style={s.bold}>Post an opening</Text>
      <Choice value={kind} onChange={setKind} options={Object.entries(OPENING_KIND_LABEL).map(([value, label]) => ({ value, label }))} />
      <ChipRow>{POSITIONS.map((p) => <Chip key={p} label={p} selected={positions.includes(p)} onPress={() => setPositions((ps) => (ps.includes(p) ? ps.filter((x) => x !== p) : [...ps, p]))} />)}</ChipRow>
      <Field value={date} onChangeText={setDate} placeholder="Date (YYYY-MM-DD, optional)" />
      <Field value={details} onChangeText={setDetails} placeholder="What you're looking for, tryout location…" multiline maxLength={2000} />
      <Button title="Post opening" onPress={save} />
    </Card>
  );
}

export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, profile } = useAuth();
  const me = session?.user.id ?? null;
  const [team, setTeam] = useState<Any | null | undefined>(undefined);
  const [openings, setOpenings] = useState<Any[]>([]);
  const [interests, setInterests] = useState<Any[]>([]);
  const [myAthletes, setMyAthletes] = useState<Any[]>([]);

  const load = useCallback(async () => {
    const { data: t } = await supabase.from("teams").select("*, coach:profiles(display_name, coach_verified)").eq("id", id).maybeSingle();
    setTeam(t);
    if (!t) return;
    const { data: os } = await supabase.from("openings").select("*").eq("team_id", id).order("created_at", { ascending: false });
    setOpenings(os ?? []);
    const ids = (os ?? []).map((o) => o.id);
    if (me && ids.length) {
      const { data: ins } = await supabase
        .from("interests")
        .select("id, opening_id, note, status, coach_reply, athlete:athletes(id, first_name, last_initial, birth_year, positions, level), sender:profiles(display_name)")
        .in("opening_id", ids);
      setInterests(ins ?? []);
    }
    if (me && profile?.role !== "coach") {
      const { data: as } = await supabase.from("athletes").select("id, first_name, last_initial").eq("owner_id", me);
      setMyAthletes(as ?? []);
    }
  }, [id, me, profile]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (team === undefined) return <Screen><Muted>Loading…</Muted></Screen>;
  if (team === null) return <Screen><Muted>This team isn&apos;t available.</Muted></Screen>;
  const isCoach = me === team.coach_id;

  function more() {
    if (!me) return router.push("/sign-in");
    Alert.alert(team.team_name, undefined, [
      { text: "Report team listing", onPress: () => reportContent({ teamId: team.id }, me) },
      { text: "Block coach", style: "destructive", onPress: () => blockUser(team.coach_id, me, team.coach?.display_name ?? "this coach", () => router.back()) },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: team.team_name, headerRight: !isCoach ? () => <Pressable onPress={more} hitSlop={12}><Text style={{ fontSize: 22, color: colors.pitch }}>⋯</Text></Pressable> : undefined }} />
      <Card>
        <Muted>{team.club_name}</Muted>
        <Title>{team.team_name}</Title>
        <ChipRow>
          <Chip label={`${team.gender} ${ageGroup(team.birth_year)} (${team.birth_year})`} />
          <Chip label={LEVEL_LABEL[team.level]} />
          {team.league && <Chip label={team.league} />}
          <Chip label={`📍 ${team.town}`} />
        </ChipRow>
        {team.practice_schedule ? <Text style={s.body}>🗓️ {team.practice_schedule}</Text> : null}
        {team.annual_cost ? <Text style={s.body}>💵 {team.annual_cost}</Text> : null}
        {team.description ? <Text style={s.body}>{team.description}</Text> : null}
        <Muted>Coach: {team.coach?.display_name} {team.coach?.coach_verified ? "✅ Verified" : "(not yet verified)"}</Muted>
      </Card>

      {isCoach && <NewOpening teamId={id} onDone={load} />}

      <Text style={[s.bold, { fontSize: 18 }]}>Openings</Text>
      {openings.length === 0 && <Muted>No openings right now.</Muted>}
      {openings.map((o) => {
        const forThis = interests.filter((i) => i.opening_id === o.id);
        return (
          <Card key={o.id} style={{ opacity: o.is_open ? 1 : 0.6 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={s.bold}>{OPENING_KIND_LABEL[o.kind]}{o.is_open ? "" : " (closed)"}</Text>
              {o.event_date ? <Text style={s.muted}>📅 {o.event_date}</Text> : null}
            </View>
            <ChipRow>{o.positions.map((p: string) => <Chip key={p} label={p} />)}</ChipRow>
            {o.details ? <Text style={s.body}>{o.details}</Text> : null}

            {isCoach && o.is_open && (
              <Pressable onPress={async () => { await supabase.from("openings").update({ is_open: false }).eq("id", o.id); load(); }}>
                <Muted style={{ textDecorationLine: "underline" }}>Close opening</Muted>
              </Pressable>
            )}
            {isCoach && forThis.map((i) => <Reply key={i.id} interest={i} onDone={load} />)}

            {!isCoach && o.is_open && me && myAthletes.length > 0 && (
              forThis.length > 0 ? forThis.map((i) => (
                <View key={i.id} style={{ backgroundColor: "#f0fdf4", borderRadius: 10, padding: 10 }}>
                  <Text style={s.body}>Interest sent for {athleteName(i.athlete)} · <Text style={s.bold}>{i.status}</Text></Text>
                  {i.coach_reply ? <Text style={s.body}>Coach: “{i.coach_reply}”</Text> : null}
                </View>
              )) : <InterestForm openingId={o.id} athletes={myAthletes} onSent={load} />
            )}
            {!me && o.is_open && <Button title="Sign in to express interest" variant="ghost" onPress={() => router.push("/sign-in")} />}
          </Card>
        );
      })}
    </Screen>
  );
}

