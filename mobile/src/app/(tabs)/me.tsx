import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, Text } from "react-native";
import { Button, Card, Muted, Screen, Title, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { ageGroup, athleteName, colors, OPENING_KIND_LABEL } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

 
type Any = any;

export default function Me() {
  const { session, profile } = useAuth();
  const [athletes, setAthletes] = useState<Any[]>([]);
  const [teams, setTeams] = useState<Any[]>([]);
  const [interests, setInterests] = useState<Any[]>([]);

  useFocusEffect(useCallback(() => {
    if (!session) return;
    const uid = session.user.id;
    if (profile?.role === "coach") {
      supabase.from("teams").select("id, club_name, team_name, birth_year, gender").eq("coach_id", uid).then(({ data }) => setTeams(data ?? []));
    } else {
      supabase.from("athletes").select("id, first_name, last_initial, birth_year, looking_for_team").eq("owner_id", uid).then(({ data }) => setAthletes(data ?? []));
      supabase
        .from("interests")
        .select("id, status, coach_reply, athlete:athletes(first_name, last_initial), opening:openings(kind, team:teams(id, club_name, team_name))")
        .eq("sender_id", uid)
        .order("created_at", { ascending: false })
        .then(({ data }) => setInterests(data ?? []));
    }
  }, [session, profile]));

  if (!session || !profile) {
    return (
      <Screen>
        <Title>Me</Title>
        <Button title="Sign in" onPress={() => router.push("/sign-in")} />
        <Button title="Settings & legal" variant="ghost" onPress={() => router.push("/settings")} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>Hi, {profile.display_name}</Title>
      {profile.banned && <Card style={{ backgroundColor: "#fef2f2" }}><Text style={{ color: colors.danger }}>Your account is suspended for violating our Terms. Contact support if you think this is a mistake.</Text></Card>}

      {profile.role === "coach" ? (
        <>
          {!profile.coach_verified && (
            <Card style={{ backgroundColor: colors.amberBg }}>
              <Text style={{ color: colors.amberInk }}>Not verified yet. Email your club affiliation and SafeSport certificate to support to get the ✅ badge.</Text>
            </Card>
          )}
          <Text style={[s.bold, { fontSize: 18 }]}>Your teams</Text>
          {teams.map((t) => (
            <Pressable key={t.id} onPress={() => router.push(`/team/${t.id}`)}>
              <Card><Text style={s.bold}>{t.club_name} · {t.team_name}</Text><Muted>{t.gender} {ageGroup(t.birth_year)}</Muted></Card>
            </Pressable>
          ))}
          <Button title="+ Add team" onPress={() => router.push("/team/new")} />
        </>
      ) : (
        <>
          <Text style={[s.bold, { fontSize: 18 }]}>{profile.role === "parent" ? "Your players" : "Your player card"}</Text>
          {athletes.map((a) => (
            <Pressable key={a.id} onPress={() => router.push(`/athlete/${a.id}`)}>
              <Card>
                <Text style={s.bold}>{athleteName(a)} <Text style={s.muted}>{ageGroup(a.birth_year)}</Text></Text>
                {a.looking_for_team && <Text style={{ color: colors.pitch, fontWeight: "600" }}>Looking for a team</Text>}
              </Card>
            </Pressable>
          ))}
          {(profile.role === "parent" || athletes.length === 0) && <Button title="+ Add player" onPress={() => router.push("/athlete/new")} />}
          <Text style={[s.bold, { fontSize: 18 }]}>Team interest</Text>
          {interests.length === 0 && <Muted>Nothing sent yet. Browse the Teams tab.</Muted>}
          {interests.map((i) => (
            <Pressable key={i.id} onPress={() => i.opening?.team && router.push(`/team/${i.opening.team.id}`)}>
              <Card>
                <Text style={s.body}><Text style={s.bold}>{athleteName(i.athlete)}</Text> → {i.opening?.team?.club_name} {i.opening?.team?.team_name} ({OPENING_KIND_LABEL[i.opening?.kind]})</Text>
                <Text style={s.body}>Status: <Text style={s.bold}>{i.status}</Text></Text>
                {i.coach_reply ? <Text style={s.body}>Coach: “{i.coach_reply}”</Text> : null}
              </Card>
            </Pressable>
          ))}
        </>
      )}
      <Button title="⚙️ Settings" variant="ghost" onPress={() => router.push("/settings")} />
    </Screen>
  );
}
