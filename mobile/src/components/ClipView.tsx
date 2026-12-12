import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Heart, Lock, MessageCircle, MoreHorizontal, Play, Share2, Target } from "lucide-react-native";
import { VideoView } from "expo-video";
import LookLayers from "@/components/LookLayers";
import { lookById } from "@/lib/edits";
import { useEditedPlayer } from "@/lib/useEditedPlayer";
import { useEffect, useState } from "react";
import { Alert, Pressable, Share, StyleSheet, Text, View } from "react-native";
import type { Clip } from "@/lib/clips";
import { ageGroup, athleteName, colors, fonts, shortLevel, WEB_URL } from "@/lib/constants";
import { blockUser, reportContent } from "@/lib/safety";
import { supabase } from "@/lib/supabase";

/** Full-height video card used in the swipe feed and on player profiles. */
export default function ClipView({ clip, me, active, height, onRemoved }: {
  clip: Clip; me: string | null; active: boolean; height: number; onRemoved?: (opts: { blockedOwner?: string }) => void;
}) {
  const player = useEditedPlayer(clip.video_url, clip.edits);
  const look = lookById(clip.edits.look);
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
        { text: "Edit clip", onPress: () => router.push(`/clip-edit/${clip.id}`) },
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
    <View style={{ height, backgroundColor: "#05070d" }}>
      {clip.video_url ? (
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setPaused((p) => !p)} accessibilityLabel={paused ? "Play video" : "Pause video"}>
          <VideoView
            player={player}
            style={[StyleSheet.absoluteFill, look.brightness !== 1 ? { filter: [{ brightness: look.brightness }] } : null]}
            contentFit="contain"
            nativeControls={false}
          />
          <LookLayers edits={clip.edits} />
        </Pressable>
      ) : (
        <Text style={{ color: "#aaa", margin: "auto", fontFamily: fonts.body }}>This video couldn&apos;t load.</Text>
      )}
      {paused && (
        <View pointerEvents="none" style={styles.pause}>
          <Play size={34} color="#fff" fill="#fff" />
        </View>
      )}

      <LinearGradient pointerEvents="none" colors={["transparent", "rgba(0,0,0,0.65)"]} style={styles.fade} />
      {clip.edits.speed === 0.5 && (
        <View pointerEvents="none" style={styles.slowmo}><Text style={styles.slowmoText}>Slow-mo</Text></View>
      )}

      <View style={styles.rail}>
        <Pressable onPress={toggleLike} style={styles.railBtn} accessibilityLabel={liked ? "Unlike" : "Like"} accessibilityState={{ selected: liked }}>
          <Heart size={32} color={liked ? colors.red : "#fff"} fill={liked ? colors.red : "transparent"} strokeWidth={2} />
          <Text style={styles.count}>{likes}</Text>
        </Pressable>
        <Pressable onPress={() => router.push(`/comments/${clip.id}`)} style={styles.railBtn} accessibilityLabel="Comments">
          <MessageCircle size={30} color="#fff" strokeWidth={2} />
          <Text style={styles.count}>{clip.comment_count}</Text>
        </Pressable>
        {visibility === "public" && (
          <Pressable
            onPress={() => {
              const url = `${WEB_URL}/clips/${clip.id}`;
              Share.share({ message: `${athleteName(clip.athlete)} on Pitchside: ${url}`, url });
            }}
            style={styles.railBtn}
            accessibilityLabel="Share"
          >
            <Share2 size={28} color="#fff" strokeWidth={2} />
          </Pressable>
        )}
        <Pressable onPress={menu} style={styles.railBtn} accessibilityLabel={isOwner ? "Clip options" : "Report or block"}>
          <MoreHorizontal size={30} color="#fff" strokeWidth={2} />
        </Pressable>
      </View>

      <View style={styles.meta} pointerEvents="box-none">
        <Pressable onPress={() => router.push(`/athlete/${clip.athlete.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={styles.badge}><Text style={styles.badgeText}>{ageGroup(clip.athlete.birth_year)}</Text></View>
          <View>
            <Text style={styles.name}>{athleteName(clip.athlete)}</Text>
            <Text style={styles.tags}>
              {[shortLevel(clip.athlete.level), clip.athlete.positions.slice(0, 2).join("/")].filter(Boolean).join(", ")}
            </Text>
          </View>
          {visibility === "private" && (
            <View style={styles.private}><Lock size={12} color={colors.ink} /><Text style={styles.privateText}>Private</Text></View>
          )}
        </Pressable>
        {clip.caption ? <Text style={styles.caption} numberOfLines={3}>{clip.caption}</Text> : null}
        {clip.athlete.looking_for_team ? (
          <View style={styles.looking}><Target size={14} color={colors.ink} /><Text style={styles.lookingText}>Looking for a team</Text></View>
        ) : null}
      </View>
    </View>
  );
}

const shadow = { textShadowColor: "rgba(0,0,0,0.5)", textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } };
const styles = StyleSheet.create({
  pause: { position: "absolute", alignSelf: "center", top: "44%", width: 72, height: 72, borderRadius: 36, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center", paddingLeft: 4 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 220 },
  slowmo: { position: "absolute", left: 14, top: 64, backgroundColor: "rgba(13,27,46,0.7)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  slowmoText: { color: "#fff", fontFamily: fonts.bold, fontSize: 12 },
  rail: { position: "absolute", right: 10, bottom: 120, gap: 20, alignItems: "center" },
  railBtn: { alignItems: "center", minWidth: 48, minHeight: 48, gap: 2 },
  count: { color: "#fff", fontFamily: fonts.displayBlack, fontSize: 16, ...shadow },
  meta: { position: "absolute", left: 16, right: 84, bottom: 26, gap: 10 },
  badge: { width: 46, height: 46, borderRadius: 12, backgroundColor: colors.kit, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#fff", fontFamily: fonts.displayBlack, fontSize: 20 },
  name: { color: "#fff", fontFamily: fonts.display, fontSize: 24, lineHeight: 26, ...shadow },
  tags: { color: "rgba(255,255,255,0.88)", fontFamily: fonts.semi, fontSize: 13, ...shadow },
  looking: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: colors.yellow, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  lookingText: { fontFamily: fonts.bold, fontSize: 12, color: colors.ink },
  private: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.yellow, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
  privateText: { fontFamily: fonts.bold, fontSize: 11, color: colors.ink },
  caption: { color: "#fff", fontFamily: fonts.body, fontSize: 15, lineHeight: 21, ...shadow },
});
