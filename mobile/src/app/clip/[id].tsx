import { Stack, router, useLocalSearchParams } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ClipView from "@/components/ClipView";
import { Press } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fetchClips, type Clip } from "@/lib/clips";
import { fonts } from "@/lib/constants";

/** One clip, full screen (opened from a clip someone sent in a chat, or a link). */
export default function ClipScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const [clip, setClip] = useState<Clip | null | undefined>(undefined);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    fetchClips(session?.user.id ?? null, { postId: id, limit: 1 }).then((c) => setClip(c[0] ?? null));
  }, [id, session?.user.id]);

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <Stack.Screen options={{ headerShown: false }} />
      {clip === undefined ? (
        <ActivityIndicator color="#fff" style={{ marginTop: 200 }} />
      ) : clip === null ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Text style={{ color: "#fff", fontFamily: fonts.bold, fontSize: 18, textAlign: "center" }}>This clip isn&apos;t available.</Text>
          <Text style={{ color: "#bbb", fontFamily: fonts.body, fontSize: 15, textAlign: "center", marginTop: 8 }}>It may be private or removed.</Text>
        </View>
      ) : height > 0 ? (
        <ClipView clip={clip} me={session?.user.id ?? null} active height={height} onRemoved={() => router.back()} />
      ) : null}
      <Press onPress={() => router.back()} accessibilityLabel="Back" hitSlop={12}
        style={{ position: "absolute", top: insets.top + 8, left: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" }}>
        <ChevronLeft size={26} color="#fff" />
      </Press>
    </View>
  );
}
