import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Text, View } from "react-native";
import { Check, MapPin, Trophy, Users } from "lucide-react-native";
import { Button, Muted, Notice, Panel, Press, Screen, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { ageGroup, athleteName, colors, fonts, GENDER_LABEL, shortLevel } from "@/lib/constants";
import { setPendingJoin } from "@/lib/pendingJoin";
import { friendlyError, supabase } from "@/lib/supabase";

type InviteTeam = { id: string; club_name: string; team_name: string; birth_year: number; gender: string; level: string; town: string; league: string | null; coach_name: string; player_count: number };
type Card = { id: string; first_name: string; last_initial: string; birth_year: number; positions: string[] };

export default function JoinTeam() {
  const code = String(useLocalSearchParams<{ code: string }>().code ?? "").trim().toUpperCase();
  const { session, profile } = useAuth();
  const me = session?.user.id ?? null;
  const [team, setTeam] = useState<InviteTeam | null | undefined>(undefined);
  const [cards, setCards] = useState<Card[]>([]);
  const [onTeam, setOnTeam] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc("team_by_invite", { p_code: code });
    const t = ((data ?? []) as InviteTeam[])[0] ?? null;
    setTeam(t);
    if (!t || !me) return;
    // Your own cards, plus cards of teens who linked you as their parent.
    const { data: links } = await supabase.from("guardian_links").select("player_id").eq("parent_id", me).eq("status", "accepted");
    const { data: cs } = await supabase.from("athletes").select("id, first_name, last_initial, birth_year, positions")
      .in("owner_id", [me, ...(links ?? []).map((l) => l.player_id as string)]).order("first_name");
    const list = (cs ?? []) as Card[];
    setCards(list);
    const { data: already } = list.length ? await supabase.from("team_players").select("athlete_id").eq("team_id", t.id).in("athlete_id", list.map((c) => c.id)) : { data: [] };
    const on = new Set((already ?? []).map((r) => r.athlete_id as string));
    setOnTeam(on);
    const open = list.filter((c) => !on.has(c.id));
    setPicked((p) => (p.length ? p : open.length === 1 ? [open[0].id] : []));
  }, [code, me]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function join() {
    setBusy(true);
    const { data, error } = await supabase.rpc("join_team", { p_code: code, p_athletes: picked });
    setBusy(false);
    if (error) return Alert.alert("Couldn't join", friendlyError(error));
    router.replace(`/team/${data}?joined=1`);
  }

  if (team === undefined) return <Screen><Muted>Loading…</Muted></Screen>;
  if (team === null) {
    return (
      <Screen>
        <Text style={{ fontFamily: fonts.display, fontSize: 30, color: colors.ink }}>This code doesn&apos;t work</Text>
        <Muted>The coach may have made a new link. Ask them for the new code or QR code.</Muted>
        <Button title="Try another code" variant="ghost" onPress={() => router.replace("/join")} />
      </Screen>
    );
  }

  const open = cards.filter((c) => !onTeam.has(c.id));
  let action: React.ReactNode;
  if (!me) {
    action = <Button title="Sign in or create an account to join" onPress={() => router.push("/sign-in")} />;
  } else if (profile?.role === "coach") {
    action = <Notice>This code is for families. Coach accounts can&apos;t join a team as a player.</Notice>;
  } else if (cards.length === 0) {
    action = (
      <View style={{ gap: 8 }}>
        <Muted>First, add your player. You&apos;ll come right back here to join.</Muted>
        <Button title="Add your player" onPress={() => { setPendingJoin(code); router.push("/athlete/new"); }} />
      </View>
    );
  } else {
    action = (
      <View style={{ gap: 10 }}>
        <Text style={[s.semi, { fontSize: 15 }]}>{cards.length > 1 ? "Who's joining?" : "Joining"}</Text>
        {cards.map((c) => {
          const already = onTeam.has(c.id);
          const on = picked.includes(c.id);
          return (
            <Press key={c.id} disabled={already || busy} onPress={() => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))}
              accessibilityRole="checkbox" accessibilityState={{ checked: on || already, disabled: already }}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, borderWidth: 2,
                borderColor: on ? colors.ink : colors.line, backgroundColor: on ? colors.ink : already ? colors.field : "#fff" }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? "#fff" : colors.line, backgroundColor: on ? "#fff" : "transparent", alignItems: "center", justifyContent: "center" }}>
                {on || already ? <Check size={15} color={colors.ink} strokeWidth={3} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.bold, { fontSize: 16, color: on ? "#fff" : colors.ink }]}>{athleteName(c)}</Text>
                <Text style={{ fontFamily: fonts.body, fontSize: 14, color: on ? "rgba(255,255,255,0.75)" : colors.inkSoft }}>
                  {already ? "Already on this team" : [ageGroup(c.birth_year), c.positions?.slice(0, 2).join("/")].filter(Boolean).join(" · ")}
                </Text>
              </View>
            </Press>
          );
        })}
        {open.length > 0
          ? <Button title={`Join ${team.team_name}`} onPress={join} loading={busy} disabled={picked.length === 0} />
          : <Muted>Everyone&apos;s already on this team.</Muted>}
      </View>
    );
  }

  return (
    <Screen>
      <Muted style={{ textAlign: "center" }}>You&apos;re invited to join</Muted>
      <Panel>
        <View style={{ flexDirection: "row", gap: 14, padding: 16, alignItems: "center" }}>
          <View style={{ width: 76, borderRadius: 16, backgroundColor: colors.ink, alignItems: "center", paddingVertical: 10 }}>
            <Text style={{ fontFamily: fonts.displayBlack, fontSize: 34, lineHeight: 36, color: "#fff" }}>{ageGroup(team.birth_year)}</Text>
            <Text style={{ fontFamily: fonts.semi, fontSize: 11, color: "rgba(255,255,255,0.7)" }}>{GENDER_LABEL[team.gender]} {team.birth_year}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Muted style={{ fontSize: 14 }} numberOfLines={1}>{team.club_name}</Muted>
            <Text style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 28, color: colors.ink }}>{team.team_name}</Text>
            <Muted style={{ fontSize: 13 }}>{shortLevel(team.level)} · Coach {team.coach_name}</Muted>
          </View>
        </View>
        <View style={[{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 6, paddingHorizontal: 16, paddingVertical: 12 }, s.row]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><MapPin size={15} color={colors.inkSoft} /><Muted style={{ fontSize: 14 }}>{team.town}</Muted></View>
          {team.league ? <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Trophy size={15} color={colors.inkSoft} /><Muted style={{ fontSize: 14 }}>{team.league}</Muted></View> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Users size={15} color={colors.inkSoft} />
            <Muted style={{ fontSize: 14 }}>{team.player_count === 0 ? "Be the first to join" : `${team.player_count} on the team`}</Muted></View>
        </View>
      </Panel>
      {action}
      <Muted style={{ fontSize: 12, textAlign: "center" }}>Only the coach and families on the team can see its roster. The coach can message you, and you&apos;ll get team updates.</Muted>
    </Screen>
  );
}
