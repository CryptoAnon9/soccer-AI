import { router } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import type { Clip } from "@/lib/clips";
import { ageGroup, athleteName, LEVEL_LABEL } from "@/lib/constants";
import { blockUser, reportContent } from "@/lib/safety";
import { supabase } from "@/lib/supabase";

/** Full-height video card used in the swipe feed and on player profiles. */
export default function ClipView({ clip, me, active, height, onRemoved }: {
  clip: Clip; me: string | null; active: boolean; height: number; onRemoved?: (opts: { blockedOwner?: string }) => void;
}) {
  const player = useVideoPlayer(clip.video_url, (p) => {
    p.loop = true;
    p.muted = false;
  });
  const [paused, setPaused] = useState(false);
  const [liked, setLiked] = useState(clip.liked_by_me);
  const [likes, setLikes] = useState(clip.like_count);
  const [visibility, setVisibility] = useState(clip.visibility);
  const isOwner = me === clip.athlete.owner_id;

  useEffect(() => {
    if (active && !paused) player.play();
    else player.pause();
  }, [active, paused, player]);

  const needLogin = () => {
    if (!me) router.push("/sign-in");
    return !me;
  };

  async function toggleLike() {
    if (needLogin()) return;
    const next = !liked;
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    if (next) await supabase.from("likes").insert({ post_id: clip.id, user_id: me });
    else await supabase.from("likes").delete().eq("post_id", clip.id).eq("user_id", me!);
  }

  function menu() {
    if (needLogin()) return;
    if (isOwner) {
      Alert.alert("Your clip", undefined, [
        {
          text: visibility === "public" ? "Make private" : "Make public",
          onPress: async () => {
            const next = visibility === "public" ? "private" : "public";
            setVisibility(next);
            await supabase.from("posts").update({ visibility: next }).eq("id", clip.id);
          },
        },
        {
          text: "Delete clip",
          style: "destructive",
          onPress: async () => {
            await supabase.from("posts").delete().eq("id", clip.id);
            await supabase.storage.from("clips").remove([clip.video_path]);
            onRemoved?.({});
          },
        },
        { text: "Cancel", style: "cancel" },
      ]);
    } else {
      Alert.alert(athleteName(clip.athlete), undefined, [
        { text: "Report clip", onPress: () => reportContent({ postId: clip.id }, me!) },
        { text: "Block account", style: "destructive", onPress: () => blockUser(clip.athlete.owner_id, me!, "this account", () => onRemoved?.({ blockedOwner: clip.athlete.owner_id })) },
        { text: "Cancel", style: "cancel" },
      ]);
    }
  }

  return (
    <View style={{ height, backgroundColor: "#000" }}>
      {clip.video_url ? (
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setPaused((p) => !p)}>
          <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />
        </Pressable>
      ) : (
        <Text style={{ color: "#aaa", margin: "auto" }}>Video unavailable</Text>
      )}
      {paused && <Text pointerEvents="none" style={styles.pause}>▶︎</Text>}

      <View style={styles.rail}>
        <Pressable onPress={toggleLike} style={styles.railBtn} accessibilityLabel="Like">
          <Text style={styles.icon}>{liked ? "💚" : "🤍"}</Text>
          <Text style={styles.count}>{likes}</Text>
        </Pressable>
        <Pressable onPress={() => router.push(`/comments/${clip.id}`)} style={styles.railBtn} accessibilityLabel="Comments">
          <Text style={styles.icon}>💬</Text>
          <Text style={styles.count}>{clip.comment_count}</Text>
        </Pressable>
        <Pressable onPress={menu} style={styles.railBtn} accessibilityLabel={isOwner ? "Clip options" : "Report or block"}>
          <Text style={styles.icon}>⋯</Text>
        </Pressable>
      </View>

      <View style={styles.meta} pointerEvents="box-none">
        <Pressable onPress={() => router.push(`/athlete/${clip.athlete.id}`)}>
          <Text style={styles.name}>{athleteName(clip.athlete)}</Text>
        </Pressable>
        <Text style={styles.tags}>
          {[ageGroup(clip.athlete.birth_year), LEVEL_LABEL[clip.athlete.level], ...clip.athlete.positions.slice(0, 2)].join(" · ")}
          {visibility === "private" ? "  🔒 Private" : ""}
        </Text>
        {clip.caption ? <Text style={styles.caption} numberOfLines={3}>{clip.caption}</Text> : null}
      </View>
    </View>
  );
}

const shadow = { textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } };
const styles = StyleSheet.create({
  pause: { position: "absolute", alignSelf: "center", top: "45%", fontSize: 56, color: "rgba(255,255,255,0.8)" },
  rail: { position: "absolute", right: 10, bottom: 110, gap: 18, alignItems: "center" },
  railBtn: { alignItems: "center", minWidth: 44, minHeight: 44 },
  icon: { fontSize: 30, color: "#fff", ...shadow },
  count: { color: "#fff", fontWeight: "700", fontSize: 13, ...shadow },
  meta: { position: "absolute", left: 14, right: 80, bottom: 24, gap: 4 },
  name: { color: "#fff", fontSize: 18, fontWeight: "800", ...shadow },
  tags: { color: "#eee", fontSize: 13, fontWeight: "600", ...shadow },
  caption: { color: "#fff", fontSize: 15, ...shadow },
});

