import { useFocusEffect, router } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View, type ListViewToken } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import ClipView from "@/components/ClipView";
import { useAuth } from "@/lib/auth";
import { fetchClips, type Clip } from "@/lib/clips";
import { colors, fonts } from "@/lib/constants";
import Logo from "@/components/Logo";

export default function Feed() {
  const { session } = useAuth();
  const me = session?.user.id ?? null;
  const [clips, setClips] = useState<Clip[]>([]);
  const [height, setHeight] = useState(0);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(true);
  const [focused, setFocused] = useState(true);
  const loadingMore = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setClips(await fetchClips(me));
    setLoading(false);
  }, [me]);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      if (clips.length === 0) load();
      return () => setFocused(false); // pause video when leaving the tab
    }, [load, clips.length]),
  );

  async function loadMore() {
    if (loadingMore.current || clips.length === 0) return;
    loadingMore.current = true;
    const more = await fetchClips(me, { before: clips[clips.length - 1].created_at });
    setClips((c) => [...c, ...more.filter((m) => !c.some((x) => x.id === m.id))]);
    loadingMore.current = false;
  }

  // must be stable for FlatList; setActive never changes
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    if (viewableItems[0]?.index != null) setActive(viewableItems[0].index);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {loading && clips.length === 0 ? (
        <ActivityIndicator color="#fff" style={{ marginTop: 200 }} />
      ) : clips.length === 0 ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
          <Text style={{ color: "#fff", fontSize: 30, fontFamily: fonts.display }}>No highlights yet</Text>
          <Text style={{ color: "#bbb", textAlign: "center", fontFamily: fonts.body, fontSize: 16 }}>Post the first clip and it shows up here for everyone.</Text>
          <Pressable onPress={load} style={{ padding: 8 }}><Text style={{ color: "#fff", fontFamily: fonts.bold, textDecorationLine: "underline" }}>Refresh</Text></Pressable>
        </View>
      ) : height > 0 ? (
        <FlatList
          data={clips}
          keyExtractor={(c) => c.id}
          renderItem={({ item, index }) => (
            <ClipView
              clip={item}
              me={me}
              height={height}
              active={focused && index === active}
              onRemoved={({ blockedOwner }) =>
                setClips((cs) => cs.filter((c) => c.id !== item.id && (!blockedOwner || c.athlete.owner_id !== blockedOwner)))
              }
            />
          )}
          pagingEnabled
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
      <SafeAreaView edges={["top"]} style={{ position: "absolute", top: 0, left: 0, right: 0 }} pointerEvents="box-none">
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 4 }} pointerEvents="box-none">
          <Logo size={24} light />
          {!session && (
            <Pressable onPress={() => router.push("/sign-in")} style={{ backgroundColor: colors.kit, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 }}>
              <Text style={{ color: "#fff", fontFamily: fonts.bold }}>Sign in</Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}
