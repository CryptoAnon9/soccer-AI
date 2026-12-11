import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Dimensions, Text, View } from "react-native";
import ClipView from "@/components/ClipView";
import { Button, Card, Chip, ChipRow, Muted, Screen, Title, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fetchClips, type Clip } from "@/lib/clips";
import { ageGroup, athleteName, colors, LEVEL_LABEL } from "@/lib/constants";
import { blockUser, reportContent } from "@/lib/safety";
import { supabase } from "@/lib/supabase";

 
type Any = any;

export default function AthleteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const me = session?.user.id ?? null;
  const [a, setA] = useState<Any | null | undefined>(undefined);
  const [clips, setClips] = useState<Clip[]>([]);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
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
  }, [id, me]);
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
      <Card>
        <Title>{athleteName(a)}</Title>
        <Muted>{[a.town, `${a.gender} ${ageGroup(a.birth_year)}`].filter(Boolean).join(" · ")}</Muted>
        <ChipRow>
          {a.looking_for_team && <Chip label="Looking for a team" selected />}
          <Chip label={LEVEL_LABEL[a.level]} />
          {a.positions.map((p: string) => <Chip key={p} label={p} />)}
        </ChipRow>
        {a.bio ? <Text style={s.body}>{a.bio}</Text> : null}
        <Muted>{followers} followers · {clips.length} clips</Muted>
        {isOwner ? (
          <View style={{ gap: 8 }}>
            <Button title="Post a clip" onPress={() => router.push("/post")} />
            <Button variant="ghost" title={a.looking_for_team ? "Stop looking for a team" : "Mark as looking for a team"} onPress={() => toggle("looking_for_team")} />
            <Button variant="ghost" title={a.comments_enabled ? "Turn comments off" : "Turn comments on"} onPress={() => toggle("comments_enabled")} />
          </View>
        ) : (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title={following ? "Following" : "Follow"} variant={following ? "ghost" : "primary"} onPress={follow} style={{ flex: 1 }} />
            {me && <Button title="Report" variant="ghost" onPress={() => reportContent({ athleteId: a.id }, me)} />}
            {me && <Button title="Block" variant="ghost" onPress={() => blockUser(a.owner_id, me, "this account", () => router.back())} />}
          </View>
        )}
      </Card>
      {clips.length === 0 && <Muted>No clips yet.</Muted>}
      {clips.map((c) => (
        <View key={c.id} style={{ borderRadius: 16, overflow: "hidden" }}>
          <ClipView
            clip={c}
            me={me}
            height={clipHeight}
            active={playing === c.id}
            onRemoved={({ blockedOwner }) => (blockedOwner ? router.back() : setClips((cs) => cs.filter((x) => x.id !== c.id)))}
          />
          {playing !== c.id && (
            <Button title="▶︎ Play" onPress={() => setPlaying(c.id)} style={{ position: "absolute", top: 12, left: 12, backgroundColor: colors.pitch }} />
          )}
        </View>
      ))}
    </Screen>
  );
}
