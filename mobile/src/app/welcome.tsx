import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { ChevronRight, Clapperboard, GraduationCap, Search, Shirt } from "lucide-react-native";
import { Heading, Muted, Press, Screen, Title, s } from "@/components/ui";
import SuggestedPlayers from "@/components/SuggestedPlayers";
import { useAuth } from "@/lib/auth";
import { ageGroup, colors } from "@/lib/constants";
import { supabase } from "@/lib/supabase";
import { suggestedPlayers, type Suggestion } from "@/lib/suggestions";

type Card = { id: string; first_name: string; birth_year: number; gender: string };

/** Right after a family's first player card: pick what to do first. */
export default function Welcome() {
  const { session, profile } = useAuth();
  const me = session?.user.id ?? null;
  const { width } = useWindowDimensions();
  const [card, setCard] = useState<Card | null>(null);
  const [players, setPlayers] = useState<Suggestion[]>([]);

  useEffect(() => {
    if (!me) return;
    (async () => {
      const { data } = await supabase.from("athletes").select("id, first_name, birth_year, gender").eq("owner_id", me).order("created_at", { ascending: false }).limit(1).maybeSingle();
      const c = (data as Card | null) ?? null;
      setCard(c);
      setPlayers(await suggestedPlayers(me, c?.birth_year ?? null, 6).catch(() => []));
    })();
  }, [me]);

  const isParent = profile?.role === "parent";
  const teen = profile?.role === "player" || (card ? new Date().getFullYear() - card.birth_year >= 14 : false);
  const group = card ? `${ageGroup(card.birth_year)} ${card.gender === "coed" ? "coed" : card.gender}` : "your age group";
  const choices = [
    { key: "find", icon: Search, title: "Find a team", text: `Tryouts, open spots and guest play for ${group}${profile?.town ? ` near ${profile.town}` : ""}`, go: () => router.replace("/(tabs)/teams") },
    { key: "join", icon: Shirt, title: "Join my team", text: "Got a link or code from your coach? Get on the roster", go: () => router.push("/join") },
    { key: "post", icon: Clapperboard, title: "Post a highlight", text: `Share ${isParent && card ? `${card.first_name}'s` : "your"} best goal, save or skill`, go: () => router.replace("/(tabs)/post") },
    ...(teen ? [{ key: "rec", icon: GraduationCap, title: "Get recruited", text: "Browse college programs and message verified college coaches", go: () => router.push("/colleges") }] : []),
  ];

  return (
    <Screen>
      <Title>{isParent && card ? `${card.first_name} is all set` : "You're all set"}</Title>
      <Muted style={{ fontSize: 17 }}>What do you want to do first?</Muted>
      {choices.map(({ key, icon: Icon, title, text, go }) => (
        <Press key={key} onPress={go} style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: "#fff" }}>
          <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" }}><Icon size={21} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Text style={[s.bold, { fontSize: 17 }]}>{title}</Text>
            <Muted style={{ fontSize: 14 }}>{text}</Muted>
          </View>
          <ChevronRight size={20} color={colors.inkSoft} />
        </Press>
      ))}
      {me && players.length > 0 && (
        <View style={{ gap: 8, marginTop: 8 }}>
          <Heading>Players to follow</Heading>
          <Muted>Their new clips show up in your Following feed.</Muted>
          <SuggestedPlayers players={players} me={me} width={width - 32} />
        </View>
      )}
      <Press onPress={() => router.replace("/(tabs)")} style={{ alignSelf: "center", padding: 12 }}>
        <Text style={[s.semi, { color: colors.inkSoft }]}>Just watch clips</Text>
      </Press>
    </Screen>
  );
}
