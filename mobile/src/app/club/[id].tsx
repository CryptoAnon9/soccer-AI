import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Check, Globe, MapPin } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { Button, Heading, Muted, Panel, Screen, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { ageGroup, colors, fonts, GENDER_LABEL, shortLevel, WEB_URL } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

 
type Any = any;

export default function ClubScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const me = session?.user.id ?? null;
  const [club, setClub] = useState<Any | null | undefined>(undefined);
  const [teams, setTeams] = useState<Any[]>([]);
  const [posts, setPosts] = useState<Any[]>([]);
  const [following, setFollowing] = useState(false);

  const load = useCallback(async () => {
    const { data: c } = await supabase.from("clubs").select("*").eq("id", id).maybeSingle();
    setClub(c);
    if (!c) return;
    const [{ data: t }, { data: p }, f] = await Promise.all([
      supabase.from("teams").select("id, team_name, birth_year, gender, level").eq("club_id", id).order("birth_year", { ascending: false }),
      supabase.from("club_posts").select("id, body, created_at, author:profiles(display_name)").eq("club_id", id).order("created_at", { ascending: false }).limit(20),
      me ? supabase.from("club_follows").select("club_id").eq("club_id", id).eq("user_id", me).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    setTeams(t ?? []); setPosts(p ?? []); setFollowing(!!f.data);
  }, [id, me]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (club === undefined) return <Screen><Muted>Loading…</Muted></Screen>;
  if (club === null) return <Screen><Muted>This club isn&apos;t available.</Muted></Screen>;

  async function toggleFollow() {
    if (!me) return router.push("/sign-in");
    setFollowing(!following);
    if (following) await supabase.from("club_follows").delete().eq("user_id", me).eq("club_id", id);
    else await supabase.from("club_follows").insert({ user_id: me, club_id: id });
  }

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: club.name }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        {club.logo_url ? <Image source={{ uri: club.logo_url }} style={{ width: 72, height: 72, borderRadius: 16 }} /> : (
          <View style={{ width: 72, height: 72, borderRadius: 16, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontFamily: fonts.displayBlack, fontSize: 30, color: "#fff" }}>{club.name.slice(0, 2).toUpperCase()}</Text>
          </View>
        )}
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 30, lineHeight: 31, color: colors.ink }}>{club.name}</Text>
          {club.town ? <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><MapPin size={14} color={colors.inkSoft} /><Muted style={{ fontSize: 14 }}>{club.town}</Muted></View> : null}
        </View>
      </View>
      {club.description ? <Text style={s.body}>{club.description}</Text> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {me !== club.owner_id && <Button title={following ? "Following" : "Follow club"} icon={following ? Check : undefined} variant={following ? "ghost" : "primary"} onPress={toggleFollow} style={{ flex: 1 }} />}
        {club.website ? <Button title="Website" icon={Globe} variant="ghost" onPress={() => WebBrowser.openBrowserAsync(club.website)} style={{ flex: 1 }} /> : null}
      </View>
      {me === club.owner_id && <Button title="Manage club on the website" variant="ghost" onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/clubs/${id}`)} />}

      <Heading style={{ marginTop: 8 }}>Teams</Heading>
      {teams.length === 0 ? <Muted>No teams linked yet.</Muted> : (
        <Panel>
          {teams.map((t, i) => (
            <Pressable key={t.id} onPress={() => router.push(`/team/${t.id}`)} style={[{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }, i > 0 && s.row]}>
              <View style={{ width: 52, borderRadius: 10, backgroundColor: colors.ink, alignItems: "center", paddingVertical: 5 }}>
                <Text style={{ fontFamily: fonts.displayBlack, fontSize: 20, color: "#fff" }}>{ageGroup(t.birth_year)}</Text>
                <Text style={{ fontFamily: fonts.semi, fontSize: 10, color: "rgba(255,255,255,0.7)" }}>{GENDER_LABEL[t.gender]}</Text>
              </View>
              <View><Text style={[s.bold, { fontSize: 16 }]}>{t.team_name}</Text><Muted style={{ fontSize: 14 }}>{shortLevel(t.level)}</Muted></View>
            </Pressable>
          ))}
        </Panel>
      )}

      <Heading style={{ marginTop: 8 }}>Announcements</Heading>
      {posts.length === 0 ? <Muted>No announcements yet.</Muted> : (
        <Panel>
          {posts.map((p, i) => (
            <View key={p.id} style={[{ padding: 14, gap: 4 }, i > 0 && s.row]}>
              <Muted style={{ fontSize: 13 }}>{p.author?.display_name} · {new Date(p.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</Muted>
              <Text style={s.body}>{p.body}</Text>
            </View>
          ))}
        </Panel>
      )}
    </Screen>
  );
}
