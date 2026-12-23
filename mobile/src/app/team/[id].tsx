import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Image, Linking, Text, View } from "react-native";
import { BadgeCheck, CalendarDays, CalendarPlus, Clapperboard, Clock, Lock, MapPin, MessageCircle, MoreHorizontal, Pencil, Trophy, Users, Wallet } from "lucide-react-native";
import { Button, Card, Chip, ChipRow, Choice, Field, Heading, Muted, Notice, Panel, PositionBox, Screen, s, Press } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { ageGroup, athleteName, colors, fonts, GENDER_LABEL, LEVEL_LABEL, OPENING_KIND_LABEL, POSITIONS, shortLevel, WEB_URL } from "@/lib/constants";
import { blockUser, reportContent } from "@/lib/safety";
import { InviteCard, Roster, TeamUpdates, type RosterRow, type TeamUpdate } from "@/components/TeamRoster";
import { friendlyError, supabase } from "@/lib/supabase";
import { fetchClips, type Clip } from "@/lib/clips";

 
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
      <Button title="Tell the coach" onPress={send} loading={busy} />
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
    <View style={{ gap: 8, borderTopWidth: 1, borderColor: colors.line, paddingTop: 12 }}>
      <Press onPress={() => router.push(`/athlete/${interest.athlete.id}`)}>
        <Text style={[s.bold, { fontSize: 16, color: colors.kit }]}>{athleteName(interest.athlete)}</Text>
      </Press>
      <Muted style={{ fontSize: 14 }}>{ageGroup(interest.athlete.birth_year)}, {shortLevel(interest.athlete.level)}{interest.athlete.positions.length ? `, ${interest.athlete.positions.join("/")}` : ""} · from {interest.sender?.display_name}</Muted>
      {interest.note ? <Text style={s.body}>“{interest.note}”</Text> : null}
      {interest.sender?.role === "parent" && (
        <Press onPress={() => router.push(`/messages/new?to=${interest.sender.id}&athlete=${interest.athlete.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <MessageCircle size={16} color={colors.kit} /><Text style={[s.semi, { color: colors.kit }]}>Message family</Text>
        </Press>
      )}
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
  const [time, setTime] = useState("");
  const [where, setWhere] = useState("");
  async function save() {
    const event_date = /^\d{4}-\d{2}-\d{2}$/.test(date.trim()) ? date.trim() : null;
    const { error } = await supabase.from("openings").insert({
      team_id: teamId, kind, positions, details: details.trim() || null, event_date, event_time: time.trim() || null, location: where.trim() || null,
    });
    if (error) return Alert.alert("Couldn't post", friendlyError(error));
    setDetails(""); setPositions([]); setDate(""); setTime(""); setWhere("");
    onDone();
  }
  return (
    <Card>
      <Heading>Post an opening</Heading>
      <Choice value={kind} onChange={setKind} options={Object.entries(OPENING_KIND_LABEL).map(([value, label]) => ({ value, label }))} />
      <ChipRow>{POSITIONS.map((p) => <Chip key={p} label={p} selected={positions.includes(p)} onPress={() => setPositions((ps) => (ps.includes(p) ? ps.filter((x) => x !== p) : [...ps, p]))} />)}</ChipRow>
      <Field label="Date (optional)" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
      <Field label="Time (optional)" value={time} onChangeText={setTime} placeholder="6:00 PM" maxLength={20} />
      <Field label="Location (optional)" value={where} onChangeText={setWhere} placeholder="Gateway Park, Field 2" maxLength={160} />
      <Field value={details} onChangeText={setDetails} placeholder="What you're looking for, tryout location…" multiline maxLength={2000} />
      <Button title="Post opening" onPress={save} />
    </Card>
  );
}

export default function TeamScreen() {
  const { id, joined } = useLocalSearchParams<{ id: string; joined?: string }>();
  const { session, profile } = useAuth();
  const me = session?.user.id ?? null;
  const [team, setTeam] = useState<Any | null | undefined>(undefined);
  const [openings, setOpenings] = useState<Any[]>([]);
  const [interests, setInterests] = useState<Any[]>([]);
  const [myAthletes, setMyAthletes] = useState<Any[]>([]);
  const [rsvps, setRsvps] = useState<Any[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [collegeCoach, setCollegeCoach] = useState(false);
  // Roster, updates and invite code (migration 0019; empty before it runs).
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [updates, setUpdates] = useState<TeamUpdate[]>([]);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  // Team clips (migration 0024; none before it runs).
  const [teamClips, setTeamClips] = useState<Clip[]>([]);

  const load = useCallback(async () => {
    const { data: t } = await supabase.from("teams").select("*, coach:profiles(display_name, coach_verified), club:clubs(id, name)").eq("id", id).maybeSingle();
    setTeam(t);
    if (!t) return;
    if (me) {
      const [r, u, c] = await Promise.all([
        supabase.rpc("team_roster", { t: id }),
        supabase.from("team_posts").select("id, body, created_at").eq("team_id", id).order("created_at", { ascending: false }).limit(20),
        t.coach_id === me ? supabase.rpc("team_invite_code", { t: id }) : Promise.resolve({ data: null }),
      ]);
      setRoster((r.data ?? []) as RosterRow[]);
      setUpdates((u.data ?? []) as TeamUpdate[]);
      setInviteCode(typeof c.data === "string" ? c.data : null);
    }
    if (profile?.role === "player") {
      // "*" so this works before migration 0012
      const { data: c } = await supabase.from("profiles").select("*").eq("id", t.coach_id).maybeSingle();
      setCollegeCoach(!!c?.college_verified);
    }
    fetchClips(me ?? null, { teamId: id, limit: 12 }).then(setTeamClips, () => setTeamClips([]));
    const { data: os } = await supabase.from("openings").select("*").eq("team_id", id).order("created_at", { ascending: false });
    setOpenings(os ?? []);
    const ids = (os ?? []).map((o) => o.id);
    if (me && ids.length) {
      const { data: ins } = await supabase
        .from("interests")
        .select("id, opening_id, note, status, coach_reply, athlete:athletes(id, first_name, last_initial, birth_year, positions, level), sender:profiles(id, display_name, role)")
        .in("opening_id", ids);
      setInterests(ins ?? []);
    }
    if (me && profile?.role !== "coach") {
      const { data: as } = await supabase.from("athletes").select("id, first_name, last_initial").eq("owner_id", me);
      setMyAthletes(as ?? []);
    }
    const tryouts = (os ?? []).filter((o) => o.kind === "tryout").map((o) => o.id);
    if (tryouts.length) {
      const [{ data: rs }, cs] = await Promise.all([
        me ? supabase.from("rsvps").select("opening_id, athlete_id, athlete:athletes(first_name, last_initial)").in("opening_id", tryouts) : Promise.resolve({ data: [] }),
        Promise.all(tryouts.map(async (oid) => [oid, ((await supabase.rpc("rsvp_count", { o: oid })).data as number) ?? 0] as const)),
      ]);
      setRsvps(rs ?? []);
      setCounts(Object.fromEntries(cs));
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
      <Stack.Screen options={{ title: team.team_name, headerRight: !isCoach ? () => <Press onPress={more} hitSlop={12} accessibilityLabel="Report or block"><MoreHorizontal size={24} color={colors.kit} /></Press> : undefined }} />
      <Panel>
        <View style={{ flexDirection: "row", gap: 16, padding: 16 }}>
          <View style={{ width: 88, borderRadius: 16, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center", paddingVertical: 12 }}>
            <Text style={{ fontFamily: fonts.displayBlack, fontSize: 40, lineHeight: 40, color: "#fff" }}>{ageGroup(team.birth_year)}</Text>
            <Text style={{ fontFamily: fonts.semi, fontSize: 11, color: "rgba(255,255,255,0.7)" }}>{GENDER_LABEL[team.gender]} {team.birth_year}</Text>
          </View>
          <View style={{ flex: 1, justifyContent: "center", gap: 2 }}>
            {team.club ? (
              <Press onPress={() => router.push(`/club/${team.club.id}`)}><Text style={[s.semi, { fontSize: 14, color: colors.kit }]}>{team.club.name}</Text></Press>
            ) : <Muted style={{ fontSize: 14 }}>{team.club_name}</Muted>}
            <Text style={{ fontFamily: fonts.display, fontSize: 30, lineHeight: 31, color: colors.ink }}>{team.team_name}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
              <Chip label={LEVEL_LABEL[team.level]} tone="kit" />
            </View>
          </View>
        </View>
        <View style={[{ padding: 16, gap: 10 }, s.row]}>
          {([
            [MapPin, team.town], [Trophy, team.league], [Clock, team.practice_schedule], [Wallet, team.annual_cost],
          ] as const).filter(([, v]) => !!v).map(([Icon, v]) => (
            <View key={String(v)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Icon size={18} color={colors.inkSoft} />
              <Text style={[s.body, { flex: 1 }]}>{v}</Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Muted>Coach {team.coach?.display_name}</Muted>
            {team.coach?.coach_verified ? <BadgeCheck size={16} color={colors.kit} accessibilityLabel="Verified coach" /> : <Muted style={{ fontSize: 13 }}>(not yet verified)</Muted>}
          </View>
        </View>
        {team.description ? <Text style={[s.body, { padding: 16 }, s.row]}>{team.description}</Text> : null}
        {me && !isCoach && profile && ((profile.role === "parent") || (profile.role === "player" && collegeCoach)) && (
          <Press onPress={() => router.push(`/messages/new?to=${team.coach_id}&team=${id}`)} style={[{ flexDirection: "row", alignItems: "center", gap: 6, padding: 14 }, s.row]}>
            <MessageCircle size={16} color={colors.kit} /><Text style={[s.semi, { color: colors.kit }]}>{profile.role === "player" ? "Message coach (your parent is included)" : "Message coach"}</Text>
          </Press>
        )}
        {isCoach && (
          <Press onPress={() => router.push(`/team-edit/${id}`)} style={[{ flexDirection: "row", alignItems: "center", gap: 6, padding: 14 }, s.row]}>
            <Pencil size={16} color={colors.kit} /><Text style={[s.semi, { color: colors.kit }]}>Edit team</Text>
          </Press>
        )}
      </Panel>

      {joined && roster.some((r) => r.mine) ? (
        <Notice>You&apos;re on the team. The coach can message you now, and you&apos;ll get team updates.</Notice>
      ) : null}
      {isCoach && inviteCode ? <InviteCard teamId={id} teamName={team.team_name} url={`${WEB_URL}/join/${inviteCode}`} code={inviteCode} onReset={load} /> : null}
      {(isCoach || roster.some((r) => r.mine)) && (
        <>
          <TeamUpdates teamId={id} isCoach={isCoach} coachName={team.coach?.display_name ?? ""} updates={updates}
            families={new Set(roster.map((r) => r.contact_id ?? r.athlete_id)).size} onChange={load} />
          <Roster teamId={id} isCoach={isCoach} roster={roster} onChange={load} />
        </>
      )}

      {(isCoach || teamClips.length > 0) && (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Heading>Team clips</Heading>
            {isCoach && <Button title="Post a clip" icon={Clapperboard} onPress={() => router.push({ pathname: "/post", params: { team: id } })} />}
          </View>
          {teamClips.length === 0 ? (
            <Muted>Post goals, training sessions or a tryout promo for the whole team. To give one player a clip, tap the send icon next to their name in the roster.</Muted>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
              {teamClips.map((c) => (
                <Press key={c.id} onPress={() => router.push(`/clip/${c.id}`)} accessibilityRole="link" accessibilityLabel={c.caption ? `Team clip: ${c.caption}` : "Team clip"}
                  style={{ width: "32.5%", aspectRatio: 9 / 16, borderRadius: 8, overflow: "hidden", backgroundColor: colors.ink }}>
                  {c.poster_url ? <Image source={{ uri: c.poster_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" /> : null}
                  {c.visibility === "private" ? <View style={{ position: "absolute", top: 6, right: 6 }}><Lock size={13} color="#fff" /></View> : null}
                </Press>
              ))}
            </View>
          )}
        </View>
      )}

      {isCoach && <NewOpening teamId={id} onDone={load} />}

      <Heading style={{ marginTop: 8 }}>Openings</Heading>
      {openings.length === 0 && <Muted>No openings right now.</Muted>}
      {openings.map((o) => {
        const forThis = interests.filter((i) => i.opening_id === o.id);
        return (
          <Card key={o.id} style={{ opacity: o.is_open ? 1 : 0.6 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Chip label={`${OPENING_KIND_LABEL[o.kind]}${o.is_open ? "" : " · closed"}`} tone={o.is_open ? "yellow" : undefined} />
              {o.event_date ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <CalendarDays size={15} color={colors.inkSoft} />
                  <Muted style={{ fontSize: 14 }}>{new Date(`${o.event_date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}{o.event_time ? `, ${o.event_time}` : ""}</Muted>
                </View>
              ) : null}
            </View>
            {o.positions.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{o.positions.map((p: string) => <PositionBox key={p} p={p} size="sm" />)}</View>}
            {o.details ? <Text style={s.body}>{o.details}</Text> : null}
            {o.location ? (
              <Press onPress={() => Linking.openURL(`https://maps.apple.com/?q=${encodeURIComponent(`${o.location}, ${team.town ?? ""}`)}`)} accessibilityLabel={`Open ${o.location} in Maps`} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <MapPin size={15} color={colors.inkSoft} /><Muted style={{ fontSize: 14, textDecorationLine: "underline" }}>{o.location}</Muted>
              </Press>
            ) : null}
            {o.kind === "tryout" && (counts[o.id] ?? 0) > 0 ? <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Users size={15} color={colors.inkSoft} /><Muted style={{ fontSize: 14 }}>{counts[o.id]} going</Muted></View> : null}
            {o.kind === "tryout" && o.is_open && o.event_date ? (
              <Press onPress={() => Linking.openURL(`${WEB_URL}/api/ics/${o.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <CalendarPlus size={15} color={colors.kit} /><Text style={[s.semi, { color: colors.kit, fontSize: 14 }]}>Add to calendar</Text>
              </Press>
            ) : null}
            {o.kind === "tryout" && o.is_open && !isCoach && me && myAthletes.length > 0 ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {myAthletes.map((a) => {
                  const going = rsvps.some((r) => r.opening_id === o.id && r.athlete_id === a.id);
                  return (
                    <Button key={a.id} title={going ? `${athleteName(a)} is going ✓` : `${athleteName(a)} is going`} variant={going ? "primary" : "ghost"}
                      onPress={async () => {
                        if (going) await supabase.from("rsvps").delete().eq("opening_id", o.id).eq("athlete_id", a.id);
                        else await supabase.from("rsvps").insert({ opening_id: o.id, athlete_id: a.id, sender_id: me });
                        load();
                      }} />
                  );
                })}
              </View>
            ) : null}
            {isCoach && o.kind === "tryout" && rsvps.some((r) => r.opening_id === o.id) ? (
              <Muted style={{ fontSize: 14 }}>Going: {rsvps.filter((r) => r.opening_id === o.id).map((r) => athleteName(r.athlete)).join(", ")}</Muted>
            ) : null}

            {isCoach && o.is_open && (
              <Press onPress={async () => { await supabase.from("openings").update({ is_open: false }).eq("id", o.id); load(); }}>
                <Text style={[s.semi, { color: colors.inkSoft }]}>Close opening</Text>
              </Press>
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

