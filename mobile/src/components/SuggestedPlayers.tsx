import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { Image, Text, View } from "react-native";
import { Check, Play, Plus } from "lucide-react-native";
import { Press } from "@/components/ui";
import { ageGroup, athleteName, colors, fonts } from "@/lib/constants";
import { setFollowing, useFollowing } from "@/lib/followState";
import { supabase } from "@/lib/supabase";
import type { Suggestion } from "@/lib/suggestions";

function FollowButton({ p, me, dark, onFollow }: { p: Suggestion; me: string; dark?: boolean; onFollow?: () => void }) {
  const following = useFollowing(p.id, false);
  async function toggle() {
    const next = !following;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFollowing(p.id, next);
    if (next) onFollow?.();
    const { error } = next
      ? await supabase.from("follows").upsert({ follower_id: me, athlete_id: p.id }, { onConflict: "follower_id,athlete_id", ignoreDuplicates: true })
      : await supabase.from("follows").delete().eq("follower_id", me).eq("athlete_id", p.id);
    if (error) setFollowing(p.id, !next);
  }
  const bg = following ? (dark ? "rgba(255,255,255,0.15)" : colors.field) : dark ? "#fff" : colors.ink;
  const fg = following ? (dark ? "#fff" : colors.inkSoft) : dark ? colors.ink : "#fff";
  return (
    <Press onPress={toggle} accessibilityRole="button" accessibilityState={{ selected: following }} accessibilityLabel={following ? `Unfollow ${athleteName(p)}` : `Follow ${athleteName(p)}`}
      style={{ height: 34, borderRadius: 17, backgroundColor: bg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, marginTop: 6 }}>
      {following ? <Check size={14} color={fg} strokeWidth={3} /> : <Plus size={14} color={fg} strokeWidth={3} />}
      <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: fg }}>{following ? "Following" : "Follow"}</Text>
    </Press>
  );
}

/** Players to follow, three across: preview image, name, age group, Follow. */
export default function SuggestedPlayers({ players, me, dark, width, onFollow }: { players: Suggestion[]; me: string; dark?: boolean; width: number; onFollow?: () => void }) {
  const gap = 10;
  const w = (width - gap * 2) / 3;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
      {players.map((p) => (
        <View key={p.id} style={{ width: w }}>
          <Press onPress={() => router.push(`/athlete/${p.id}`)} style={{ width: w, height: w * (4 / 3), borderRadius: 14, overflow: "hidden", backgroundColor: dark ? "rgba(255,255,255,0.1)" : colors.ink }}>
            {p.poster_url ? <Image source={{ uri: p.poster_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
              : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Play size={22} color="rgba(255,255,255,0.4)" /></View>}
            <View style={{ position: "absolute", top: 7, left: 7, backgroundColor: "#fff", borderRadius: 7, paddingHorizontal: 5, paddingVertical: 1 }}>
              <Text style={{ fontFamily: fonts.displayBlack, fontSize: 13, color: colors.ink }}>{ageGroup(p.birth_year)}</Text>
            </View>
            <View style={{ position: "absolute", left: 7, right: 7, bottom: 6 }}>
              <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 13, color: "#fff", textShadowColor: "rgba(0,0,0,0.7)", textShadowRadius: 4 }}>{athleteName(p)}</Text>
              <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 11, color: "rgba(255,255,255,0.8)", textShadowColor: "rgba(0,0,0,0.7)", textShadowRadius: 4 }}>
                {[p.positions.slice(0, 2).join("/"), `${p.clips} ${p.clips === 1 ? "clip" : "clips"}`].filter(Boolean).join(" · ")}
              </Text>
            </View>
          </Press>
          <FollowButton p={p} me={me} dark={dark} onFollow={onFollow} />
        </View>
      ))}
    </View>
  );
}
