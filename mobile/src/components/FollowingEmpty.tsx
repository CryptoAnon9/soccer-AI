import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, useWindowDimensions, View } from "react-native";
import { Press } from "@/components/ui";
import SuggestedPlayers from "@/components/SuggestedPlayers";
import { fonts } from "@/lib/constants";
import { myPlayerYear, suggestedPlayers, type Suggestion } from "@/lib/suggestions";

/** The Following tab before you follow anyone: players to follow right there. */
export default function FollowingEmpty({ me, onRefresh }: { me: string; onRefresh: () => void }) {
  const { width } = useWindowDimensions();
  const [players, setPlayers] = useState<Suggestion[] | null>(null);
  const [followed, setFollowed] = useState(false);
  useEffect(() => {
    let live = true;
    myPlayerYear(me).then((y) => suggestedPlayers(me, y, 6)).then((p) => live && setPlayers(p), () => live && setPlayers([]));
    return () => { live = false; };
  }, [me]);

  const pill = (label: string, onPress: () => void, solid: boolean) => (
    <Press onPress={onPress} style={{ paddingHorizontal: 18, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: solid ? "#fff" : "transparent", borderWidth: solid ? 0 : 1, borderColor: "rgba(255,255,255,0.3)" }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: solid ? "#000" : "#fff" }}>{label}</Text>
    </Press>
  );

  return (
    <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 16, gap: 14 }}>
      <Text style={{ color: "#fff", fontSize: 28, fontFamily: fonts.display, textAlign: "center" }}>Follow players to fill this feed</Text>
      <Text style={{ color: "#bbb", textAlign: "center", fontFamily: fonts.body, fontSize: 15 }}>Their new clips show up here. Teammates show up on their own once you join your team.</Text>
      {players === null ? <ActivityIndicator color="#fff" style={{ marginVertical: 30 }} />
        : players.length ? <SuggestedPlayers players={players} me={me} dark width={width - 32} onFollow={() => setFollowed(true)} /> : null}
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
        {followed ? pill("See their clips", onRefresh, true) : pill("Join your team", () => router.push("/join"), true)}
        {pill("Search players", () => router.push("/search"), false)}
      </View>
    </View>
  );
}
