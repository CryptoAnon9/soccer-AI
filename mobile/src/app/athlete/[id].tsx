import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Dimensions, Share, Switch, Text, View } from "react-native";
import ClipView from "@/components/ClipView";
import { Check, Film, Flag, MessageCircle, Pencil, Pin, Play, Plus, Share2, UserPlus } from "lucide-react-native";
import CareerSection, { type Season } from "@/components/CareerSection";
import EndorseSection from "@/components/EndorseSection";
import PlayerSticker from "@/components/PlayerSticker";
import { Button, Muted, Panel, Screen, s, Press } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fetchClips, type Clip } from "@/lib/clips";
import { athleteName, colors, fonts, WEB_URL } from "@/lib/constants";
import { blockUser, reportContent } from "@/lib/safety";
import { supabase } from "@/lib/supabase";

 
type Any = any;

export default function AthleteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, profile } = useAuth();
  const me = session?.user.id ?? null;
  const [a, setA] = useState<Any | null | undefined>(undefined);
  const [clips, setClips] = useState<Clip[]>([]);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [bySkill, setBySkill] = useState<[string, string[]][]>([]);
  const [mySkills, setMySkills] = useState<string[]>([]);
  const [shortlisted, setShortlisted] = useState(false);
  const [ownerRole, setOwnerRole] = useState<string | null>(null);
  const [teenParent, setTeenParent] = useState<string | null>(null);
  const [viewers, setViewers] = useState<{ viewer_id: string; display_name: string; school: string | null; division: string | null; last_viewed: string; views: number }[]>([]);
  const canReachParents = !!(profile?.coach_verified || profile?.college_verified);
  const clipHeight = Math.round(Dimensions.get("window").height * 0.7);

  const load = useCallback(async () => {
    const { data } = await supabase.from("athletes").select("*").eq("id", id).maybeSingle();
    setA(data);
    if (!data) return;
    const [{ count }, mine, cs] = await Promise.all([
      supabase.from("follows").select("*", { count: "exact", head: true }).eq("athlete_id", id),
      me ? supabase.from("follows").select("athlete_id").eq("athlete_id", id).eq("follower_id", me).maybeSingle() : Promise.resolve({ data: null }),
      fetchClips(me, { athleteId: id, limit: 30 }),
    ]);
    setFollowers(count ?? 0);
    setFollowing(!!mine.data);
    setClips(cs);
    const [{ data: hist }, { data: ends }, sl] = await Promise.all([
      supabase.from("athlete_history").select("id, season, team_name, club, level, honors").eq("athlete_id", id).order("season", { ascending: false }),
      supabase.from("endorsements").select("skill, coach_id, coach:profiles!endorsements_coach_id_fkey(display_name)").eq("athlete_id", id),
      me ? supabase.from("shortlists").select("athlete_id").eq("coach_id", me).eq("athlete_id", id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    setSeasons((hist ?? []) as Season[]);
    const m = new Map<string, string[]>();
     
    (ends ?? []).forEach((e: any) => m.set(e.skill, [...(m.get(e.skill) ?? []), e.coach?.display_name ?? "Coach"]));
    setBySkill([...m.entries()].sort((x, y) => y[1].length - x[1].length));
    setMySkills((ends ?? []).filter((e) => e.coach_id === me).map((e) => e.skill as string));
    setShortlisted(!!sl.data);
    // A verified coach opening the card is recorded (the database ignores everyone else);
    // whoever runs the card sees which coaches looked (migration 0016).
    if (me && data.owner_id === me) {
      const { data: v } = await supabase.rpc("card_viewers", { athlete: id });
      setViewers((v ?? []) as typeof viewers);
    } else if (profile?.role === "coach") {
      supabase.rpc("record_card_view", { athlete: id }).then(() => {});
    }
    if (profile?.role === "coach") {
      const { data: o } = await supabase.from("profiles").select("role").eq("id", data.owner_id).maybeSingle();
      setOwnerRole(o?.role ?? null);
      if (o?.role === "player" && canReachParents) {
        const { data: tp } = await supabase.rpc("card_parent", { athlete: id }); // migration 0013
        setTeenParent((tp as string | null) ?? null);
      }
    }
  }, [id, me, profile?.role, canReachParents]);
  useFocusEffect(useCallback(() => { load(); return () => setPlaying(null); }, [load]));

  if (a === undefined) return <Screen><Muted>Loading…</Muted></Screen>;
  if (a === null) return <Screen><Muted>This player isn&apos;t available.</Muted></Screen>;
  const isOwner = me === a.owner_id;

  async function toggle(field: "looking_for_team" | "comments_enabled") {
    const next = !a[field];
    setA({ ...a, [field]: next });
    await supabase.from("athletes").update({ [field]: next }).eq("id", id);
  }
  async function follow() {
    if (!me) return router.push("/sign-in");
    setFollowing(!following);
    setFollowers((n) => n + (following ? -1 : 1));
    if (following) await supabase.from("follows").delete().eq("follower_id", me).eq("athlete_id", id);
    else await supabase.from("follows").insert({ follower_id: me, athlete_id: id });
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: athleteName(a) }} />
      <PlayerSticker a={a} />
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 40, marginTop: 4 }}>
        <View style={{ alignItems: "center" }}><Text style={{ fontFamily: fonts.displayBlack, fontSize: 30, color: colors.ink }}>{clips.length}</Text><Muted style={{ fontSize: 13 }}>{clips.length === 1 ? "clip" : "clips"}</Muted></View>
        <View style={{ alignItems: "center" }}><Text style={{ fontFamily: fonts.displayBlack, fontSize: 30, color: colors.ink }}>{followers}</Text><Muted style={{ fontSize: 13 }}>followers</Muted></View>
      </View>
      {a.bio ? <Text style={[s.body, { textAlign: "center" }]}>{a.bio}</Text> : null}
      <EndorseSection
        key={`${mySkills.join()}-${shortlisted}`}
        athleteId={id} me={me} isCoach={profile?.role === "coach"} isVerified={!!profile?.coach_verified} isOwner={isOwner}
        bySkill={bySkill} mine={mySkills} shortlisted={shortlisted} onChange={load}
      />
      <Press onPress={() => { const url = `${WEB_URL}/athletes/${id}`; Share.share({ message: `${athleteName(a)} on Wazza: ${url}`, url }); }}
        style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "center", padding: 6 }} accessibilityRole="button">
        <Share2 size={18} color={colors.kit} />
        <Text style={[s.semi, { color: colors.kit, fontSize: 15 }]}>Share profile</Text>
      </Press>
      {isOwner && viewers.length > 0 && (
        <Panel style={{ padding: 14, gap: 6 }}>
          <Text style={s.bold}>Coaches who viewed this card <Text style={{ fontFamily: fonts.body, color: colors.inkSoft }}>· last 30 days</Text></Text>
          {viewers.map((v) => (
            <View key={v.viewer_id} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text numberOfLines={1} style={[s.body, { flex: 1 }]}><Text style={s.semi}>{v.display_name}</Text>{v.school ? <Text style={{ color: colors.inkSoft }}> · {v.school}{v.division ? ` (${v.division})` : ""}</Text> : null}</Text>
              <Muted style={{ fontSize: 12 }}>{new Date(v.last_viewed).toLocaleDateString("en-US", { month: "short", day: "numeric" })}{v.views > 1 ? ` · ${v.views}×` : ""}</Muted>
            </View>
          ))}
        </Panel>
      )}
      {profile?.role === "coach" && !isOwner && canReachParents && (
        <Muted style={{ textAlign: "center", fontSize: 12 }}>The family can see that you viewed this card.</Muted>
      )}
      {isOwner ? (
        <View style={{ gap: 10 }}>
          <Button title="Post a clip" icon={Plus} onPress={() => router.push("/post")} />
          <Button title="Edit player card" icon={Pencil} variant="ghost" onPress={() => router.push(`/athlete-edit/${id}`)} />
          <Button title="Make a highlight reel" icon={Film} variant="ghost" onPress={() => router.push(`/reel/${id}`)} />
          <Panel>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 10 }}>
              <Text style={[s.semi, { fontSize: 16 }]}>Looking for a team</Text>
              <Switch value={a.looking_for_team} onValueChange={() => toggle("looking_for_team")} trackColor={{ true: colors.kit }} />
            </View>
            <View style={[{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 10 }, s.row]}>
              <Text style={[s.semi, { fontSize: 16 }]}>Allow comments</Text>
              <Switch value={a.comments_enabled} onValueChange={() => toggle("comments_enabled")} trackColor={{ true: colors.kit }} />
            </View>
          </Panel>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button title={following ? "Following" : "Follow"} icon={following ? Check : UserPlus} variant={following ? "ghost" : "primary"} onPress={follow} style={{ flex: 1 }} />
          {profile?.role === "coach" && ownerRole === "player" && profile.college_verified && (
            <Button title="Message player" icon={MessageCircle} variant="ghost" style={{ flex: 1 }}
              onPress={() => router.push(`/messages/new?to=${a.owner_id}&athlete=${a.id}`)} />
          )}
          {profile?.role === "coach" && ownerRole === "player" && teenParent && (
            <Button title="Message parent" icon={MessageCircle} variant="ghost" style={{ flex: 1 }}
              onPress={() => router.push(`/messages/new?to=${teenParent}&athlete=${a.id}`)} />
          )}
          {profile?.role === "coach" && ownerRole === "parent" && (
            <Button
              title="Message parent" icon={MessageCircle} variant="ghost" style={{ flex: 1 }}
              onPress={() => profile.coach_verified
                ? router.push(`/messages/new?to=${a.owner_id}&athlete=${a.id}`)
                : Alert.alert("Get verified first", "Only verified coaches can start a chat with a family. Ask for verification from Settings.")}
            />
          )}
          {me && (
            <Press accessibilityLabel="Report or block" onPress={() => Alert.alert(athleteName(a), undefined, [
              { text: "Report player card", onPress: () => reportContent({ athleteId: a.id }, me) },
              { text: "Block account", style: "destructive", onPress: () => blockUser(a.owner_id, me, "this account", () => router.back()) },
              { text: "Cancel", style: "cancel" },
            ])} style={{ width: 50, height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.paper, alignItems: "center", justifyContent: "center" }}>
              <Flag size={20} color={colors.ink} />
            </Press>
          )}
        </View>
      )}
      <CareerSection athleteId={id} seasons={seasons} isOwner={isOwner} onChange={load} />
      {clips.length === 0 && <Muted style={{ textAlign: "center", marginTop: 12 }}>{isOwner ? "Post a highlight and it shows up here and in the feed." : "No clips yet."}</Muted>}
      {clips.length === 0 && isOwner && <Button title="Post a highlight" onPress={() => router.navigate("/post")} style={{ marginTop: 8, alignSelf: "center" }} />}
      {[...clips].sort((x, y) => (y.id === a.featured_post_id ? 1 : 0) - (x.id === a.featured_post_id ? 1 : 0)).map((c) => (
        <View key={c.id} style={{ gap: 6, marginTop: 6 }}>
        {(c.id === a.featured_post_id || isOwner) && (
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            {c.id === a.featured_post_id ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.yellow, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>
                <Pin size={12} color="#fff" /><Text style={{ fontFamily: fonts.bold, fontSize: 12, color: "#fff" }}>Pinned</Text>
              </View>
            ) : <View />}
            {isOwner && (
              <Press hitSlop={8} onPress={async () => {
                const next = c.id === a.featured_post_id ? null : c.id;
                setA({ ...a, featured_post_id: next });
                await supabase.from("athletes").update({ featured_post_id: next }).eq("id", id);
              }}>
                <Text style={[s.semi, { color: colors.inkSoft, fontSize: 14 }]}>{c.id === a.featured_post_id ? "Unpin" : "Pin to top"}</Text>
              </Press>
            )}
          </View>
        )}
        <View style={{ borderRadius: 20, overflow: "hidden" }}>
          <ClipView
            clip={c}
            me={me}
            height={clipHeight}
            active={playing === c.id}
            onRemoved={({ blockedOwner }) => (blockedOwner ? router.back() : setClips((cs) => cs.filter((x) => x.id !== c.id)))}
          />
          {playing !== c.id && (
            <Press onPress={() => setPlaying(c.id)} accessibilityLabel="Play clip" style={{ position: "absolute", top: "42%", alignSelf: "center", width: 72, height: 72, borderRadius: 36, backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center", paddingLeft: 4 }}>
              <Play size={34} color="#fff" fill="#fff" />
            </Press>
          )}
        </View>
        </View>
      ))}
    </Screen>
  );
}
