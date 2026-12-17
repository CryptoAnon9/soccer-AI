import { router } from "expo-router";
import { Lock, Play } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import { Press } from "@/components/ui";
import { ageGroup, colors, fonts } from "@/lib/constants";
import { apiGet } from "@/lib/supabase";

type Preview = { available: boolean; caption?: string | null; private?: boolean; player?: string | null; birth_year?: number | null; positions?: string[]; poster_url?: string | null };
const cache = new Map<string, Promise<Preview | null>>();

/** A clip someone sent in a chat: preview, player and caption. Tap to watch full screen. */
export default function ClipShareCard({ id, mine, onLongPress }: { id: string; mine: boolean; onLongPress?: () => void }) {
  const [p, setP] = useState<Preview | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    if (!cache.has(id)) cache.set(id, apiGet<Preview>(`/api/clips/${id}/preview`));
    cache.get(id)!.then((x) => alive && setP(x ?? { available: false }));
    return () => { alive = false; };
  }, [id]);

  const shell = { width: 190, borderRadius: 18, overflow: "hidden" as const, borderWidth: 1, borderColor: mine ? colors.ink : colors.line, backgroundColor: colors.paper, alignSelf: mine ? ("flex-end" as const) : ("flex-start" as const) };
  if (p === undefined) return <View style={[shell, { height: 300, backgroundColor: colors.field }]} />;
  if (!p?.available) return <View style={[shell, { padding: 12 }]}><Text style={{ color: colors.inkSoft, fontFamily: fonts.body }}>This clip isn&apos;t available.</Text></View>;
  return (
    <Press onPress={() => router.push(`/clip/${id}`)} onLongPress={onLongPress} style={shell} accessibilityLabel={`Watch ${p.player ?? "clip"}`}>
      <View style={{ height: 240, backgroundColor: "#000", alignItems: "center", justifyContent: "center" }}>
        {p.poster_url ? <Image source={{ uri: p.poster_url }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" /> : null}
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}><Play size={22} color="#fff" fill="#fff" /></View>
        {p.private ? (
          <View style={{ position: "absolute", top: 8, left: 8, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Lock size={11} color="#fff" /><Text style={{ color: "#fff", fontSize: 11, fontFamily: fonts.semi }}>Private</Text>
          </View>
        ) : null}
      </View>
      <View style={{ padding: 10, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.ink }}>{p.player}</Text>
        <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft }}>{[p.birth_year ? ageGroup(p.birth_year) : null, p.positions?.join("/")].filter(Boolean).join(" · ")}</Text>
        {p.caption ? <Text numberOfLines={2} style={{ fontFamily: fonts.body, fontSize: 12, color: colors.ink }}>{p.caption}</Text> : null}
      </View>
    </Press>
  );
}
