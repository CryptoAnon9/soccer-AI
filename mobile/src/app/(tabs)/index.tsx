import { useFocusEffect, useNavigation, router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, FlatList, PanResponder, RefreshControl, Text, View, useWindowDimensions, type ListViewToken } from "react-native";
import * as Haptics from "expo-haptics";
import { SafeAreaView } from "react-native-safe-area-context";
import ClipView from "@/components/ClipView";
import { useAuth } from "@/lib/auth";
import { clipSubject, fetchClips, takePrefetchedFeed, type Clip } from "@/lib/clips";
import { Bell, MessageCircle, Search } from "lucide-react-native";
import { colors, fonts } from "@/lib/constants";
import { supabase } from "@/lib/supabase";
import Logo from "@/components/Logo";
import { Press } from "@/components/ui";
import FollowingEmpty from "@/components/FollowingEmpty";
import { mergeKeepingCurrent, readFeedCache, writeFeedCache } from "@/lib/feedCache";

export default function Feed() {
  const { session, profile } = useAuth();
  const canMessage = !!profile;
  const me = session?.user.id ?? null;
  const [clips, setClips] = useState<Clip[]>([]);
  const [height, setHeight] = useState(0);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(true);
  const [focused, setFocused] = useState(true);
  const [mode, setMode] = useState<"everyone" | "following">("everyone");
  const { width } = useWindowDimensions();
  const [slide] = useState(() => new Animated.Value(0));
  const [unread, setUnread] = useState(0);
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const loadingMore = useRef(false);
  const activeRef = useRef(0);
  useEffect(() => { activeRef.current = active; }, [active]);

  const load = useCallback(async () => {
    const latest = mode !== "following";
    // Open straight onto the last feed this phone saw (its first video is in the phone's cache),
    // then swap in the fresh one, keeping whatever is on screen first.
    const cached = latest ? await readFeedCache(me) : null;
    if (cached) { setClips(cached); setActive(0); setLoading(false); } else setLoading(true);
    const early = latest ? takePrefetchedFeed(me) : null; // started at launch
    const fresh = await (early ?? fetchClips(me, latest ? {} : me ? { followingOf: me } : {}));
    if (latest && fresh.length) writeFeedCache(me, fresh);
    setClips((now) => (cached && now.length ? mergeKeepingCurrent(now[activeRef.current] ?? now[0], fresh) : fresh));
    if (!cached) setActive(0);
    setLoading(false);
  }, [me, mode]);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      if (clips.length === 0) load();
      if (me) supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me).is("read_at", null).then(({ count }) => setUnread(count ?? 0));
      if (me && canMessage) supabase.rpc("message_counts").then(({ data, error }) => {
        const c = Array.isArray(data) ? data[0] : data;
        setUnreadMsgs(error || !c ? 0 : Number(c.unread ?? 0) + Number(c.requests ?? 0));
      });
      return () => setFocused(false); // pause video when leaving the tab
    }, [load, clips.length, me, canMessage]),
  );

  async function loadMore() {
    if (loadingMore.current || clips.length === 0) return;
    loadingMore.current = true;
    const more = await fetchClips(me, { before: clips[clips.length - 1].created_at, ...(mode === "following" && me ? { followingOf: me } : {}) });
    setClips((c) => [...c, ...more.filter((m) => !c.some((x) => x.id === m.id))]);
    loadingMore.current = false;
  }

  // must be stable for FlatList; setActive never changes
  // switching Everyone / Following reloads the feed
  const firstMode = useRef(true);
  useEffect(() => {
    if (firstMode.current) { firstMode.current = false; return; }
    let alive = true;
    fetchClips(me, mode === "following" && me ? { followingOf: me } : {}).then((c) => {
      if (!alive) return;
      setClips(c);
      setActive(0);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [mode, me]);

  // Latest is the left tab and Following the right: swipe left for Following, right for Latest.
  // The feed slides out, the other tab loads, and it slides in from its own side, like TikTok.
  const switchMode = useCallback((next: "everyone" | "following") => {
    if (next === mode || !session) return;
    const dir = next === "following" ? -1 : 1;
    Haptics.selectionAsync().catch(() => {});
    Animated.timing(slide, { toValue: dir * width, duration: 180, useNativeDriver: true }).start(() => {
      setClips([]);
      setLoading(true);
      setMode(next);
      slide.setValue(-dir * width * 0.35);
      Animated.timing(slide, { toValue: 0, duration: 240, useNativeDriver: true }).start();
    });
  }, [mode, session, slide, width]);

  const pan = useMemo(() => PanResponder.create({
    // Only clearly sideways swipes toward the other tab; up/down stays with the feed.
    onMoveShouldSetPanResponderCapture: (_, g) => {
      if (!session || Math.abs(g.dx) < 18 || Math.abs(g.dx) < Math.abs(g.dy) * 1.5) return false;
      return mode === "everyone" ? g.dx < 0 : g.dx > 0;
    },
    onPanResponderMove: (_, g) => slide.setValue(g.dx * 0.5),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > Math.min(90, width * 0.22) || (Math.abs(g.vx) > 0.4 && Math.sign(g.vx) === Math.sign(g.dx))) switchMode(mode === "everyone" ? "following" : "everyone");
      else Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    },
    onPanResponderTerminate: () => Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(),
  }), [mode, session, slide, switchMode, width]);

  // Tap Clips while you're on it: jump back to the first clip; tap again at the top to refresh.
  const list = useRef<FlatList<Clip>>(null);
  const navigation = useNavigation();
  useEffect(() => {
    const off = (navigation as unknown as { addListener: (e: "tabPress", f: () => void) => () => void }).addListener("tabPress", () => {
      if (!navigation.isFocused()) return;
      Haptics.selectionAsync().catch(() => {});
      if (activeRef.current > 0) list.current?.scrollToOffset({ offset: 0, animated: true });
      else load();
    });
    return off;
  }, [navigation, load]);

  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    if (viewableItems[0]?.index != null) setActive(viewableItems[0].index);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: "#000000" }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)} {...pan.panHandlers}>
      <Animated.View style={{ flex: 1, transform: [{ translateX: slide }], opacity: slide.interpolate({ inputRange: [-width, 0, width], outputRange: [0.3, 1, 0.3] }) }}>
      {loading && clips.length === 0 ? (
        <ActivityIndicator color="#fff" style={{ marginTop: 200 }} />
      ) : clips.length === 0 && mode === "following" && me ? (
        <FollowingEmpty me={me} onRefresh={load} />
      ) : clips.length === 0 ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
          <Text style={{ color: "#fff", fontSize: 30, fontFamily: fonts.display, textAlign: "center" }}>{mode === "following" ? "Nothing from players you follow yet" : "No highlights yet"}</Text>
          <Text style={{ color: "#bbb", textAlign: "center", fontFamily: fonts.body, fontSize: 16 }}>{mode === "following" ? "Follow players from their profile and their new clips show up here." : "Post the first clip and it shows up here for everyone."}</Text>
          <Press onPress={load} style={{ padding: 8 }}><Text style={{ color: "#fff", fontFamily: fonts.bold, textDecorationLine: "underline" }}>Refresh</Text></Press>
        </View>
      ) : height > 0 ? (
        <FlatList
          ref={list}
          data={clips}
          keyExtractor={(c) => c.id}
          renderItem={({ item, index }) => (
            <ClipView
              clip={item}
              me={me}
              height={height}
              active={focused && index === active}
              onRemoved={({ blockedOwner }) =>
                setClips((cs) => cs.filter((c) => c.id !== item.id && (!blockedOwner || clipSubject(c).ownerId !== blockedOwner)))
              }
            />
          )}
          pagingEnabled
          // one clip per swipe, even on a hard fling (Android otherwise can skip several)
          disableIntervalMomentum
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          onEndReached={loadMore}
          onEndReachedThreshold={2}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          removeClippedSubviews
          refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor="#fff" />}
        />
      ) : null}
      </Animated.View>
      <SafeAreaView edges={["top"]} style={{ position: "absolute", top: 0, left: 0, right: 0 }} pointerEvents="box-none">
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 4 }} pointerEvents="box-none">
          <Logo size={24} light />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }} pointerEvents="box-none">
          <Press onPress={() => router.push("/search")} accessibilityLabel="Search" hitSlop={8} style={{ padding: 6 }}>
            <Search size={24} color="#fff" />
          </Press>
          {session && canMessage && (
            <Press onPress={() => router.push("/messages")} accessibilityLabel={unreadMsgs ? `Messages, ${unreadMsgs} new` : "Messages"} hitSlop={8} style={{ padding: 6 }}>
              <MessageCircle size={24} color="#fff" />
              {unreadMsgs > 0 && (
                <View style={{ position: "absolute", right: 2, top: 2, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 10 }}>{unreadMsgs > 9 ? "9+" : unreadMsgs}</Text>
                </View>
              )}
            </Press>
          )}
          {session && (
            <Press onPress={() => router.push("/activity")} accessibilityLabel={unread ? `Activity, ${unread} new` : "Activity"} hitSlop={8} style={{ padding: 6 }}>
              <Bell size={24} color="#fff" />
              {unread > 0 && (
                <View style={{ position: "absolute", right: 2, top: 2, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 10 }}>{unread > 9 ? "9+" : unread}</Text>
                </View>
              )}
            </Press>
          )}
          {!session && (
            <Press onPress={() => router.push("/sign-in")} style={{ backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.bold }}>Sign in</Text>
            </Press>
          )}
          </View>
        </View>
        {session && (
          <View style={{ flexDirection: "row", alignSelf: "center", marginTop: 6, backgroundColor: "rgba(0,0,0,0.35)", borderRadius: 999, padding: 3 }}>
            {(["everyone", "following"] as const).map((m) => (
              <Press key={m} onPress={() => switchMode(m)} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
                style={{ paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999, backgroundColor: mode === m ? "#fff" : "transparent" }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: mode === m ? colors.ink : "#fff" }}>{m === "everyone" ? "Latest" : "Following"}</Text>
              </Press>
            ))}
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}
