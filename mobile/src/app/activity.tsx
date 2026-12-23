import { router, useFocusEffect } from "expo-router";
import { Award, Bell, CalendarCheck, Check, Heart, Megaphone, MessageCircle, Search, Send, Trophy, UserPlus, X, type LucideIcon } from "lucide-react-native";
import { useCallback, useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { Button, Muted, s, Press } from "@/components/ui";
import { pagesFor } from "@/lib/people";
import { useAuth } from "@/lib/auth";
import { athleteName, colors, fonts } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

 
type N = any;
const ICON: Record<string, LucideIcon> = { like: Heart, comment_like: Heart, clip_offer: Send, clip_offer_ok: Check, comment: MessageCircle, follow: UserPlus, interest: Search, invited: Check, declined: X, endorsement: Award, rsvp: CalendarCheck, challenge: Trophy, club_post: Megaphone };

function ago(iso: string) {
  const sec = (Date.now() - new Date(iso).getTime()) / 1000;
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))}m`;
  if (sec < 86400) return `${Math.round(sec / 3600)}h`;
  return `${Math.round(sec / 86400)}d`;
}

function describe(n: N): { text: string; go: () => void } {
  const who = n.actor?.display_name ?? "Someone";
  const player = n.athlete ? athleteName(n.athlete) : "your player";
  const team = n.team ? `${n.team.club_name} ${n.team.team_name}` : "a team";
  const q = n.body ? `: “${n.body}”` : "";
  switch (n.type) {
    case "like": return { text: `${who} liked ${player}'s clip`, go: () => router.push(n.post_id ? `/clip/${n.post_id}` : `/athlete/${n.athlete_id}`) };
    case "clip_offer": return { text: `${who} sent a clip of ${player}. Watch it and decide if it goes on their card.`, go: () => router.push("/offers") };
    case "clip_offer_ok": return { text: `${who} added your clip to ${player}'s card`, go: () => router.push(`/clip/${n.post_id}`) };
    case "comment_like": return { text: `${who} liked your comment${q}`, go: () => router.push(`/comments/${n.post_id}`) };
    case "comment": return { text: `${who} commented${q}`, go: () => router.push(`/comments/${n.post_id}`) };
    case "follow": return { text: `${who} started following ${player}`, go: () => router.push(`/athlete/${n.athlete_id}`) };
    case "interest": return { text: `${player} is interested in ${team}${q}`, go: () => router.push(`/team/${n.team_id}`) };
    case "invited": return { text: `${team} invited ${player}${q}`, go: () => router.push(`/team/${n.team_id}`) };
    case "declined": return { text: `${team} replied about ${player}${q}`, go: () => router.push(`/team/${n.team_id}`) };
    case "endorsement": return { text: `${who} endorsed ${player}: ${n.body ?? ""}`, go: () => router.push(`/athlete/${n.athlete_id}`) };
    case "rsvp": return { text: `${player} is going to ${team}'s tryout`, go: () => router.push(`/team/${n.team_id}`) };
    case "guardian": return { text: `${who} ${n.body ?? ""}`, go: () => router.push("/settings") };
    case "view": return { text: `${who}${n.body ?? ""}`, go: () => router.push(`/athlete/${n.athlete_id}`) };
    case "team_join": return { text: n.body ?? `${player} joined ${team}`, go: () => router.push(`/team/${n.team_id}`) };
    case "reel_ready": return { text: n.body ?? "Your highlight reel is ready", go: () => router.push(`/reel/${n.athlete_id}`) };
    case "new_clip": return { text: `${player} posted a new clip`, go: () => router.push(`/clip/${n.post_id}`) };
    case "team_post": return { text: `${team}: ${n.body ?? ""}`, go: () => router.push(`/team/${n.team_id}`) };
    default: return { text: n.body ?? "", go: () => {} };
  }
}

export default function Activity() {
  const { session } = useAuth();
  const [items, setItems] = useState<N[]>([]);
  const [loading, setLoading] = useState(false);
  // Where each person's name goes: a family's player card, or a coach's team.
  const [pageOf, setPageOf] = useState<Map<string, string>>(new Map());

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    const { data } = await supabase
      .from("notifications")
      .select("id, type, body, read_at, created_at, post_id, athlete_id, team_id, actor_id, actor:profiles!notifications_actor_id_fkey(display_name), athlete:athletes(first_name, last_initial), team:teams(club_name, team_name)")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(80);
    setItems(data ?? []);
    setLoading(false);
    setPageOf(await pagesFor((data ?? []).map((n) => n.actor_id as string | null)));
    // mark read after showing
    setTimeout(() => {
      supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", session.user.id).is("read_at", null).then(() => {});
    }, 1500);
  }, [session]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <FlatList
      style={{ backgroundColor: colors.field }}
      contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
      data={items}
      keyExtractor={(n) => String(n.id)}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      ListEmptyComponent={
        loading ? undefined : (
          <View style={{ alignItems: "center", gap: 8, paddingVertical: 60 }}>
            <Bell size={28} color={colors.inkSoft} />
            <Text style={s.heading}>Nothing yet</Text>
            <Muted style={{ textAlign: "center" }}>Likes, comments, new followers and replies from coaches show up here.</Muted>
            <Button title="Watch clips" onPress={() => router.navigate("/")} style={{ marginTop: 8 }} />
          </View>
        )
      }
      renderItem={({ item: n, index }) => {
        const { text, go } = describe(n);
        const Icon = ICON[n.type] ?? Bell;
        return (
          <Press onPress={go} style={({ pressed }) => [{
            flexDirection: "row", gap: 12, padding: 14, backgroundColor: pressed ? colors.field : n.read_at ? colors.paper : colors.kitWash,
            borderTopWidth: index ? 1 : 0, borderColor: colors.line,
            borderTopLeftRadius: index === 0 ? 18 : 0, borderTopRightRadius: index === 0 ? 18 : 0,
            borderBottomLeftRadius: index === items.length - 1 ? 18 : 0, borderBottomRightRadius: index === items.length - 1 ? 18 : 0,
          }]}>
            <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: n.type === "invited" ? colors.ink : colors.field }}>
              <Icon size={18} color={n.type === "invited" ? "#fff" : colors.ink} fill={n.type === "like" ? colors.ink : "transparent"} />
            </View>
            <Text style={[s.body, { flex: 1, fontSize: 15, lineHeight: 21 }]}>
              {(() => {
                // The person's name opens their page; the rest of the row opens the notification.
                const who = n.actor?.display_name as string | undefined;
                const page = n.actor_id ? pageOf.get(n.actor_id) : undefined;
                if (!who || !page || !text.startsWith(who)) return text;
                return (
                  <>
                    <Text style={{ fontFamily: fonts.bold }} onPress={() => router.push(page as never)} suppressHighlighting={false} accessibilityRole="link">{who}</Text>
                    {text.slice(who.length)}
                  </>
                );
              })()}
            </Text>
            <Text style={{ fontFamily: fonts.semi, fontSize: 12, color: colors.inkSoft }}>{ago(n.created_at)}</Text>
          </Press>
        );
      }}
    />
  );
}
