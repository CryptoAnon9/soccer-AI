import { router, useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Bookmark, ChevronRight, ClipboardList, Plus, Send, Settings as SettingsIcon, Shield, Trophy, type LucideIcon } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import PlayerSticker from "@/components/PlayerSticker";
import { Button, Heading, Muted, Notice, Panel, Screen, Title, s, Press } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { ageGroup, athleteName, colors, fonts, GENDER_LABEL, OPENING_KIND_LABEL, WEB_URL } from "@/lib/constants";
import { supabase } from "@/lib/supabase";
import GetSetUp from "@/components/GetSetUp";
import { setupSteps, type SetupStep } from "@/lib/setupSteps";

 
type Any = any;
const STATUS: Record<string, string> = { sent: "Waiting for coach", invited: "Invited", declined: "Not this time" };

function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
      <Heading>{title}</Heading>
      {action && onAction && (
        <Press onPress={onAction} hitSlop={10} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Plus size={18} color={colors.kit} strokeWidth={2.6} />
          <Text style={[s.semi, { color: colors.kit, fontSize: 15 }]}>{action}</Text>
        </Press>
      )}
    </View>
  );
}

export default function Me() {
  const { session, profile } = useAuth();
  const [athletes, setAthletes] = useState<Any[]>([]);
  const [teams, setTeams] = useState<Any[]>([]);
  const [interests, setInterests] = useState<Any[]>([]);
  const [steps, setSteps] = useState<SetupStep[] | null>(null);
  const [offersWaiting, setOffersWaiting] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!session) return;
    const uid = session.user.id;
    if (profile) setupSteps({ id: uid }, profile).then(setSteps, () => setSteps(null));
    if (profile?.role === "coach") {
      supabase.from("teams").select("id, club_name, team_name, birth_year, gender").eq("coach_id", uid).then(({ data }) => setTeams(data ?? []));
    } else {
      supabase.from("athletes").select("id, first_name, last_initial, birth_year, gender, level, positions, town, looking_for_team").eq("owner_id", uid).then(({ data }) => setAthletes(data ?? []));
      // Clips a coach sent that are waiting on this family (migration 0024; 0 before it).
      supabase.from("clip_offers").select("id", { count: "exact", head: true }).eq("status", "pending").then(({ count }) => setOffersWaiting(count ?? 0));
      supabase
        .from("interests")
        .select("id, status, coach_reply, athlete:athletes(first_name, last_initial), opening:openings(kind, team:teams(id, club_name, team_name))")
        .eq("sender_id", uid)
        .order("created_at", { ascending: false })
        .then(({ data }) => setInterests(data ?? []));
    }
  }, [session, profile]));

  const linkRow = (Icon: LucideIcon, label: string, onPress: () => void, first = false) => (
    <Press key={label} onPress={onPress} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, backgroundColor: pressed ? colors.field : colors.paper }, !first && s.row]}>
      <Icon size={20} color={colors.inkSoft} />
      <Text style={[s.semi, { flex: 1, fontSize: 16 }]}>{label}</Text>
      <ChevronRight size={20} color={colors.inkSoft} />
    </Press>
  );
  const moreLinks = (
    <Panel style={{ marginTop: 8 }}>
      {offersWaiting > 0 ? linkRow(Send, offersWaiting === 1 ? "A coach sent you a clip to review" : `Coaches sent you ${offersWaiting} clips to review`, () => router.push("/offers"), true) : null}
      {linkRow(Bookmark, "Saved clips", () => router.push("/saved"), offersWaiting === 0)}
      {profile?.role === "coach" ? linkRow(ClipboardList, "Your shortlist", () => router.push("/shortlist")) : null}
      {linkRow(Shield, "Clubs", () => WebBrowser.openBrowserAsync(`${WEB_URL}/clubs`))}
      {linkRow(Trophy, "Weekly challenges", () => WebBrowser.openBrowserAsync(`${WEB_URL}/challenges`))}
    </Panel>
  );
  const settingsLink = (
    <Press onPress={() => router.push("/settings")} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, backgroundColor: pressed ? colors.field : colors.paper, borderRadius: 18, borderWidth: 1, borderColor: colors.line, marginTop: 8 }]}>
      <SettingsIcon size={20} color={colors.inkSoft} />
      <Text style={[s.semi, { flex: 1, fontSize: 16 }]}>Settings, safety and legal</Text>
      <ChevronRight size={20} color={colors.inkSoft} />
    </Press>
  );

  if (!session || !profile) {
    return (
      <Screen>
        <Title>You</Title>
        <Muted>Sign in to manage your player cards, teams and messages from coaches.</Muted>
        <Button title="Sign in" onPress={() => router.push("/sign-in")} />
        {settingsLink}
      </Screen>
    );
  }

  return (
    <Screen>
      <View>
        <Title>{profile.display_name}</Title>
        <Muted>{profile.role === "coach" ? "Coach" : profile.role === "parent" ? "Parent" : "Player"}{profile.town ? `, ${profile.town}` : ""}</Muted>
      </View>
      {profile.banned && <Notice tone="red">Your account is suspended for breaking the Terms. Contact support if you think this is a mistake.</Notice>}

      {profile.role === "coach" ? (
        <>
          {!profile.coach_verified && <Notice>Not verified yet. Email your club affiliation and a current SafeSport certificate to support to get the verified badge.</Notice>}
          <SectionHead title="Your teams" action="Add team" onAction={() => router.push("/team/new")} />
          {teams.length === 0 ? <Muted>Add your first team, then post open spots and tryouts.</Muted> : (
            <Panel>
              {teams.map((t, i) => (
                <Press key={t.id} onPress={() => router.push(`/team/${t.id}`)} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, padding: 14, backgroundColor: pressed ? colors.field : colors.paper }, i > 0 && s.row]}>
                  <View style={{ width: 56, borderRadius: 12, backgroundColor: colors.ink, alignItems: "center", paddingVertical: 6 }}>
                    <Text style={{ fontFamily: fonts.displayBlack, fontSize: 22, color: "#fff" }}>{ageGroup(t.birth_year)}</Text>
                    <Text style={{ fontFamily: fonts.semi, fontSize: 10, color: "rgba(255,255,255,0.7)" }}>{GENDER_LABEL[t.gender]}</Text>
                  </View>
                  <Text style={[s.bold, { flex: 1, fontSize: 16 }]}>{t.club_name} {t.team_name}</Text>
                  <ChevronRight size={20} color={colors.inkSoft} />
                </Press>
              ))}
            </Panel>
          )}
        </>
      ) : (
        <>
          <SectionHead
            title={profile.role === "parent" ? "Your players" : "Your player card"}
            action={profile.role === "parent" || athletes.length === 0 ? "Add player" : undefined}
            onAction={() => router.push("/athlete/new")}
          />
          {athletes.length === 0 ? <Muted>Add a player card to post clips and contact teams.</Muted> : (
            <View style={{ gap: 18 }}>
              {athletes.map((a) => (
                <Press key={a.id} onPress={() => router.push(`/athlete/${a.id}`)} accessibilityRole="link" accessibilityLabel={athleteName(a)}>
                  <PlayerSticker a={a} size="sm" />
                </Press>
              ))}
            </View>
          )}

          <SectionHead title="Teams you've contacted" />
          {interests.length === 0 ? <Muted>Nothing yet. Find open spots in the Teams tab.</Muted> : (
            <Panel>
              {interests.map((it, i) => (
                <Press key={it.id} onPress={() => it.opening?.team && router.push(`/team/${it.opening.team.id}`)} style={({ pressed }) => [{ padding: 14, gap: 4, backgroundColor: pressed ? colors.field : colors.paper }, i > 0 && s.row]}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={[s.bold, { flex: 1, fontSize: 16 }]}>{it.opening?.team?.club_name} {it.opening?.team?.team_name}</Text>
                    <View style={{ backgroundColor: it.status === "invited" ? colors.yellow : colors.field, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: it.status === "invited" ? "#fff" : colors.ink }}>{STATUS[it.status]}</Text>
                    </View>
                  </View>
                  <Muted style={{ fontSize: 14 }}>{athleteName(it.athlete)}, {OPENING_KIND_LABEL[it.opening?.kind]?.toLowerCase()}</Muted>
                  {it.coach_reply ? <Text style={[s.body, { fontSize: 15 }]}>Coach: “{it.coach_reply}”</Text> : null}
                </Press>
              ))}
            </Panel>
          )}
        </>
      )}
      {moreLinks}
      {steps && session ? <GetSetUp userId={session.user.id} steps={steps} /> : null}
      {settingsLink}
    </Screen>
  );
}
