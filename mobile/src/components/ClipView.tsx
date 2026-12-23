import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Bookmark, Check, Heart, Lock, MessageCircle, MoreHorizontal, Play, Plus, Share2, Target } from "lucide-react-native";
import { VideoView } from "expo-video";
import { useEvent } from "expo";
import * as Haptics from "expo-haptics";
import LookLayers from "@/components/LookLayers";
import { lookById } from "@/lib/edits";
import { useEditedPlayer } from "@/lib/useEditedPlayer";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Animated, Image, Pressable, Share, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { clipSubject, fastPathFor, posterPathFor, resignVideo, type Clip } from "@/lib/clips";
import { ageGroup, colors, fonts, shortLevel, WEB_URL } from "@/lib/constants";
import { blockUser, reportContent } from "@/lib/safety";
import { supabase } from "@/lib/supabase";
import { Press } from "@/components/ui";
import { setFollowing, useFollowing } from "@/lib/followState";

/** Full-height video card used in the swipe feed and on player profiles. */
/** Long captions show three lines with a "more"; tapping opens the rest. */
function Caption({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 110 || text.split("\n").length > 3;
  if (!long) return <Text style={styles.caption}>{text}</Text>;
  return (
    <Press onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
      <Text style={styles.caption} numberOfLines={open ? 12 : 3}>{text}</Text>
      <Text style={[styles.caption, { marginTop: 2, opacity: 0.7, fontSize: 13 }]}>{open ? "less" : "more"}</Text>
    </Press>
  );
}

export default function ClipView({ clip, me, active, height, onRemoved }: {
  clip: Clip; me: string | null; active: boolean; height: number; onRemoved?: (opts: { blockedOwner?: string }) => void;
}) {
  const refresh = useCallback(() => resignVideo(clip.video_path), [clip.video_path]);
  const player = useEditedPlayer(clip.video_url, clip.edits, undefined, refresh);
  // Show the preview image until the video is ready the first time (not during later buffering).
  const { status } = useEvent(player, "statusChange", { status: player.status });
  const [shown, setShown] = useState(false);
  if (status === "readyToPlay" && !shown) setShown(true);
  const [burst, setBurst] = useState<{ key: number; x: number; y: number } | null>(null);
  const clearBurst = useCallback(() => setBurst(null), []);
  const lastTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(tapTimer.current), []);
  const look = lookById(clip.edits.look);
  const [paused, setPaused] = useState(false);
  const [liked, setLiked] = useState(clip.liked_by_me);
  const [likes, setLikes] = useState(clip.like_count);
  const [visibility, setVisibility] = useState(clip.visibility);
  const [saved, setSaved] = useState(clip.saved_by_me);
  const following = useFollowing(clip.athlete?.id ?? clip.id, clip.following);
  // The "+" becomes a tick for a moment after you follow, then disappears (like TikTok).
  const [justFollowed, setJustFollowed] = useState(false);
  // Who the clip is about: a player, or a team for a clip the coach posted for the whole team.
  const subj = clipSubject(clip);
  const isOwner = !!me && me === subj.ownerId;
  const a = clip.athlete;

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
    if (next) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    if (next) await supabase.from("likes").insert({ post_id: clip.id, user_id: me });
    else await supabase.from("likes").delete().eq("post_id", clip.id).eq("user_id", me!);
  }

  async function toggleSave() {
    if (needLogin()) return;
    const next = !saved;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setSaved(next);
    const { error } = next
      ? await supabase.from("saved_clips").upsert({ post_id: clip.id, user_id: me }, { onConflict: "user_id,post_id", ignoreDuplicates: true })
      : await supabase.from("saved_clips").delete().eq("post_id", clip.id).eq("user_id", me!);
    if (error) {
      setSaved(!next);
      Alert.alert("Couldn't save this clip", error.code === "42P01" ? "Saving clips needs a database update (migration 0017)." : "Try again in a moment.");
    }
  }

  async function follow() {
    if (needLogin() || !a) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setFollowing(a.id, true);
    setJustFollowed(true);
    setTimeout(() => setJustFollowed(false), 900);
    const { error } = await supabase.from("follows").upsert({ follower_id: me, athlete_id: a.id }, { onConflict: "follower_id,athlete_id", ignoreDuplicates: true });
    if (error) {
      setFollowing(a.id, false);
      setJustFollowed(false);
      Alert.alert("Couldn't follow right now", "Try again in a moment.");
    }
  }

  // One tap pauses or plays; a quick second tap likes (never un-likes) with a heart where you tapped.
  function onTap(e: GestureResponderEvent) {
    const now = Date.now();
    const { locationX, locationY } = e.nativeEvent;
    if (now - lastTap.current < 240) {
      clearTimeout(tapTimer.current);
      lastTap.current = 0;
      setBurst({ key: now, x: locationX, y: locationY });
      if (!liked) toggleLike();
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(() => setPaused((p) => !p), 240);
  }

  function menu() {
    if (needLogin()) return;
    if (isOwner) {
      Alert.alert("Your clip", undefined, [
        ...(subj.isTeam ? [] : [{ text: "Edit clip", onPress: () => router.push(`/clip-edit/${clip.id}`) }]),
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
            await supabase.storage.from("clips").remove([clip.video_path, posterPathFor(clip.video_path), fastPathFor(clip.video_path)]);
            onRemoved?.({});
          },
        },
        { text: "Cancel", style: "cancel" },
      ]);
    } else {
      Alert.alert(subj.name, undefined, [
        { text: "Report clip", onPress: () => reportContent({ postId: clip.id }, me!) },
        { text: "Block account", style: "destructive", onPress: () => blockUser(subj.ownerId, me!, "this account", () => onRemoved?.({ blockedOwner: subj.ownerId })) },
        { text: "Cancel", style: "cancel" },
      ]);
    }
  }

  return (
    <View style={{ height, backgroundColor: "#000000" }}>
      {clip.video_url ? (
        <Pressable style={StyleSheet.absoluteFill} onPress={onTap} accessibilityLabel={paused ? "Play video" : "Pause video"} accessibilityHint="Double-tap to like">
          <VideoView
            player={player}
            style={[StyleSheet.absoluteFill, look.brightness !== 1 ? { filter: [{ brightness: look.brightness }] } : null]}
            contentFit="contain"
            nativeControls={false}
          />
          {clip.poster_url && !shown ? <Image source={{ uri: clip.poster_url }} style={StyleSheet.absoluteFill} resizeMode="contain" /> : null}
          <LookLayers edits={clip.edits} />
          {burst ? <HeartBurst key={burst.key} x={burst.x} y={burst.y} onDone={clearBurst} /> : null}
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
        {/* The player's badge with a follow "+" under it, like the profile picture on TikTok */}
        <View style={{ marginBottom: 6 }}>
          <Press onPress={() => router.push(subj.route as never)} style={styles.avatar} accessibilityRole="link" accessibilityLabel={`${subj.name}'s ${subj.isTeam ? "team page" : "profile"}`}>
            <Text style={styles.avatarText}>{ageGroup(subj.birthYear)}</Text>
          </Press>
          {!isOwner && !subj.isTeam && (!following || justFollowed) ? (
            <Press onPress={following ? undefined : follow} hitSlop={10} style={styles.plus} accessibilityLabel={following ? `Following ${subj.name}` : `Follow ${subj.name}`}>
              {following ? <Check size={13} color="#fff" strokeWidth={3.2} /> : <Plus size={14} color="#fff" strokeWidth={3.2} />}
            </Press>
          ) : null}
        </View>
        <Press onPress={toggleLike} style={styles.railBtn} accessibilityLabel={liked ? "Unlike" : "Like"} accessibilityState={{ selected: liked }}>
          <Heart size={32} color="#fff" fill={liked ? "#fff" : "transparent"} strokeWidth={2} />
          <Text style={styles.count}>{likes}</Text>
        </Press>
        <Press onPress={() => router.push(`/comments/${clip.id}`)} style={styles.railBtn} accessibilityLabel="Comments">
          <MessageCircle size={30} color="#fff" strokeWidth={2} />
          <Text style={styles.count}>{clip.comment_count}</Text>
        </Press>
        <Press onPress={toggleSave} style={styles.railBtn} accessibilityLabel={saved ? "Remove from saved" : "Save clip"} accessibilityState={{ selected: saved }}>
          <Bookmark size={29} color="#fff" fill={saved ? "#fff" : "transparent"} strokeWidth={2} />
          <Text style={styles.label}>{saved ? "Saved" : "Save"}</Text>
        </Press>
        {visibility === "public" && (
          <Press
            onPress={() => {
              // Signed in: send it to your chats (or share elsewhere from there). Signed out: system share.
              if (me) return router.push({ pathname: "/share-clip/[postId]", params: { postId: clip.id, title: subj.name } });
              const url = `${WEB_URL}/clips/${clip.id}`;
              Share.share({ message: `${subj.name} on Wazza: ${url}`, url });
            }}
            style={styles.railBtn}
            accessibilityLabel="Share"
          >
            <Share2 size={28} color="#fff" strokeWidth={2} />
          </Press>
        )}
        <Press onPress={menu} style={styles.railBtn} accessibilityLabel={isOwner ? "Clip options" : "Report or block"}>
          <MoreHorizontal size={30} color="#fff" strokeWidth={2} />
        </Press>
      </View>

      <View style={styles.meta} pointerEvents="box-none">
        <Press onPress={() => router.push(subj.route as never)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View>
            <Text style={styles.name}>{subj.name}</Text>
            <Text style={styles.tags}>
              {a
                ? [ageGroup(a.birth_year), [shortLevel(a.level), a.positions.slice(0, 2).join("/")].filter(Boolean).join(", ")].filter(Boolean).join(" · ")
                : `${ageGroup(subj.birthYear)} · Team clip`}
            </Text>
          </View>
          {visibility === "private" && (
            <View style={styles.private}><Lock size={12} color={colors.ink} /><Text style={styles.privateText}>Private</Text></View>
          )}
        </Press>
        {clip.caption ? <Caption text={clip.caption} /> : null}
        {a?.looking_for_team ? (
          <View style={styles.looking}><Target size={14} color={colors.ink} /><Text style={styles.lookingText}>Looking for a team</Text></View>
        ) : null}
      </View>
    </View>
  );
}

/** Heart that pops where you double-tapped, then floats up and fades. */
function HeartBurst({ x, y, onDone }: { x: number; y: number; onDone: () => void }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 800, useNativeDriver: true }).start(() => onDone());
  }, [t, onDone]);
  const scale = t.interpolate({ inputRange: [0, 0.15, 0.3, 1], outputRange: [0.3, 1.15, 0.95, 1.05] });
  const opacity = t.interpolate({ inputRange: [0, 0.15, 0.6, 1], outputRange: [0, 1, 1, 0] });
  const translateY = t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0, -60] });
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: x - 48, top: y - 48, opacity, transform: [{ translateY }, { scale }, { rotate: "-12deg" }] }}>
      <Heart size={96} color="#fff" fill="#fff" />
    </Animated.View>
  );
}

const shadow = { textShadowColor: "rgba(0,0,0,0.5)", textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } };
const styles = StyleSheet.create({
  pause: { position: "absolute", alignSelf: "center", top: "44%", width: 72, height: 72, borderRadius: 36, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center", paddingLeft: 4 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 220 },
  slowmo: { position: "absolute", left: 14, top: 64, backgroundColor: "rgba(0,0,0,0.7)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  slowmoText: { color: "#fff", fontFamily: fonts.bold, fontSize: 12 },
  rail: { position: "absolute", right: 10, bottom: 120, gap: 20, alignItems: "center" },
  railBtn: { alignItems: "center", minWidth: 48, minHeight: 48, gap: 2 },
  count: { color: "#fff", fontFamily: fonts.displayBlack, fontSize: 16, ...shadow },
  meta: { position: "absolute", left: 16, right: 84, bottom: 26, gap: 10 },
  avatar: { width: 50, height: 50, borderRadius: 25, borderWidth: 2, borderColor: "#fff", backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.ink, fontFamily: fonts.displayBlack, fontSize: 19 },
  plus: { position: "absolute", bottom: -10, alignSelf: "center", width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "#fff", backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" },
  label: { color: "#fff", fontFamily: fonts.bold, fontSize: 12, ...shadow },
  name: { color: "#fff", fontFamily: fonts.display, fontSize: 24, lineHeight: 26, ...shadow },
  tags: { color: "rgba(255,255,255,0.88)", fontFamily: fonts.semi, fontSize: 13, ...shadow },
  looking: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  lookingText: { fontFamily: fonts.bold, fontSize: 12, color: colors.ink },
  private: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#fff", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
  privateText: { fontFamily: fonts.bold, fontSize: 11, color: colors.ink },
  caption: { color: "#fff", fontFamily: fonts.body, fontSize: 15, lineHeight: 21, ...shadow },
});
