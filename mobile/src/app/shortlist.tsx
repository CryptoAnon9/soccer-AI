import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import PlayerSticker from "@/components/PlayerSticker";
import { Muted, Screen, s, Press } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { athleteName, colors } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

 
type Any = any;

export default function Shortlist() {
  const { session } = useAuth();
  const [rows, setRows] = useState<Any[]>([]);
  const load = useCallback(async () => {
    if (!session) return;
    const { data } = await supabase.from("shortlists")
      .select("athlete_id, athlete:athletes(id, first_name, last_initial, birth_year, gender, level, positions, town, looking_for_team)")
      .eq("coach_id", session.user.id).order("created_at", { ascending: false });
    setRows((data ?? []).filter((r: Any) => r.athlete));
  }, [session]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <Screen edges={[]}>
      <Muted>Players you&apos;ve saved while scouting. Only you can see this list.</Muted>
      {rows.length === 0 && <Muted>Nothing saved yet. Tap &ldquo;Save to shortlist&rdquo; on any player&apos;s page.</Muted>}
      {rows.map((r) => (
        <View key={r.athlete_id} style={{ gap: 6 }}>
          <Press onPress={() => router.push(`/athlete/${r.athlete.id}`)} accessibilityRole="link" accessibilityLabel={athleteName(r.athlete)}>
            <PlayerSticker a={r.athlete} size="sm" />
          </Press>
          <Press style={{ alignSelf: "flex-end" }} hitSlop={8} onPress={async () => { await supabase.from("shortlists").delete().eq("coach_id", session!.user.id).eq("athlete_id", r.athlete_id); load(); }}>
            <Text style={[s.semi, { color: colors.inkSoft }]}>Remove</Text>
          </Press>
        </View>
      ))}
    </Screen>
  );
}
