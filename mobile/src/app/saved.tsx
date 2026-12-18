import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Image, Text, useWindowDimensions, View } from "react-native";
import { Bookmark, Lock, Play } from "lucide-react-native";
import { Button, Muted, Press, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fetchClips, type Clip } from "@/lib/clips";
import { ageGroup, athleteName, colors, fonts } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

const GAP = 3;

/** Clips you bookmarked. Private to you; players aren't told. */
export default function Saved() {
  const { session } = useAuth();
  const { width } = useWindowDimensions();
  const [clips, setClips] = useState<Clip[] | null>(null);
  const [needsUpdate, setNeedsUpdate] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    const { data, error } = await supabase.from("saved_clips").select("post_id").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(90);
    setNeedsUpdate(error?.code === "42P01");
    const order = (data ?? []).map((r) => r.post_id as string);
    const found = order.length ? await fetchClips(session.user.id, { postIds: order, limit: order.length }) : [];
    const byId = new Map(found.map((c) => [c.id, c]));
    setClips(order.map((id) => byId.get(id)).filter((c): c is Clip => !!c));
  }, [session]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const tile = (width - 32 - GAP * 2) / 3;

  if (!session) {
    return (
      <View style={{ flex: 1, padding: 24, gap: 12, justifyContent: "center", backgroundColor: colors.field }}>
        <Muted style={{ textAlign: "center" }}>Sign in to see the clips you saved.</Muted>
        <Button title="Sign in" onPress={() => router.push("/sign-in")} />
      </View>
    );
  }
  if (clips === null) return <View style={{ flex: 1, justifyContent: "center", backgroundColor: colors.field }}><ActivityIndicator color={colors.ink} /></View>;

  return (
    <FlatList
      style={{ backgroundColor: colors.field }}
      contentContainerStyle={{ padding: 16, gap: GAP }}
      columnWrapperStyle={{ gap: GAP }}
      data={clips}
      numColumns={3}
      keyExtractor={(c) => c.id}
      ListHeaderComponent={
        <Muted style={{ marginBottom: 12 }}>
          {needsUpdate ? "Saved clips need a database update (migration 0017)." : "Only you can see this list, and players aren't told when you save their clip."}
        </Muted>
      }
      ListEmptyComponent={
        needsUpdate ? undefined : (
          <View style={{ alignItems: "center", paddingVertical: 60, gap: 8 }}>
            <Bookmark size={34} color={colors.line} />
            <Text style={[s.semi, { fontSize: 17 }]}>Nothing saved yet</Text>
            <Muted style={{ textAlign: "center" }}>Tap the bookmark on any clip to keep it here.</Muted>
          </View>
        )
      }
      renderItem={({ item: c }) => (
        <Press
          onPress={() => router.push(`/clip/${c.id}`)}
          accessibilityRole="link"
          accessibilityLabel={`${athleteName(c.athlete)}'s clip`}
          style={{ width: tile, height: tile * (16 / 9), borderRadius: 8, overflow: "hidden", backgroundColor: colors.ink }}
        >
          {c.poster_url ? (
            <Image source={{ uri: c.poster_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
          ) : (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Play size={26} color="rgba(255,255,255,0.4)" /></View>
          )}
          <View style={{ position: "absolute", left: 6, right: 6, bottom: 6 }}>
            <Text numberOfLines={1} style={{ color: "#fff", fontFamily: fonts.bold, fontSize: 12, textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 4 }}>
              {athleteName(c.athlete)} {ageGroup(c.athlete.birth_year)}
            </Text>
          </View>
          {c.visibility === "private" ? <View style={{ position: "absolute", top: 6, right: 6 }}><Lock size={13} color="#fff" /></View> : null}
        </Press>
      )}
    />
  );
}
