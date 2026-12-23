import { router, Stack, useFocusEffect } from "expo-router";
import { BadgeCheck, MessageCircle } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, RefreshControl, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Avatar from "@/components/Avatar";
import { Muted, s, Press } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { colors, fonts } from "@/lib/constants";
import { previewText } from "@/lib/clipLinks";
import { messagingMissing, shortTime, type ConversationRow } from "@/lib/messages";
import { supabase } from "@/lib/supabase";

export default function Inbox() {
  const { session, profile } = useAuth();
  const me = session?.user.id;
  const [rows, setRows] = useState<ConversationRow[]>([]);
  const [tab, setTab] = useState<"chats" | "requests">("chats");
  const [loading, setLoading] = useState(false);
  const [missing, setMissing] = useState(false);
  const { width } = useWindowDimensions();
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const TABS = ["chats", "requests"] as const;
  function goTab(t: "chats" | "requests") {
    setTab(t);
    pager.current?.scrollTo({ x: t === "chats" ? 0 : width, animated: true });
  }

  const [needsParent, setNeedsParent] = useState(false);

  const load = useCallback(async () => {
    if (!me) return;
    setLoading(true);
    if (profile?.role === "player") {
      const { data: links, error: e } = await supabase.rpc("my_guardian_links");
      setNeedsParent(!e && !((links ?? []) as { status: string }[]).some((l) => l.status === "accepted"));
    }
    const { data, error } = await supabase.rpc("my_conversations");
    setMissing(messagingMissing(error));
    setRows((data as ConversationRow[]) ?? []);
    setLoading(false);
  }, [me, profile?.role]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // new messages anywhere in my chats refresh the list
  useEffect(() => {
    if (!me) return;
    const ch = supabase.channel(`inbox-${me}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => load()).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [me, load]);

  const chats = rows.filter((r) => r.status === "accepted");
  const requests = rows.filter((r) => r.status === "request");

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{ title: "Messages" }} />
      {needsParent && (
        <Press onPress={() => router.push("/settings")} style={{ marginHorizontal: 16, marginTop: 10, padding: 14, borderRadius: 14, backgroundColor: colors.field }}>
          <Text style={s.body}>College coaches can message you once a parent is linked. They&apos;re included in every chat. <Text style={s.bold}>Link a parent</Text></Text>
        </Press>
      )}
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
        {(["chats", "requests"] as const).map((t) => {
          const on = tab === t;
          const n = t === "requests" ? requests.length : chats.filter((c) => c.unread).length;
          return (
            <Press key={t} onPress={() => goTab(t)} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? colors.ink : colors.field }}>
              <Text style={{ color: on ? "#fff" : colors.ink, fontFamily: fonts.semi }}>{t === "chats" ? "Chats" : "Requests"}</Text>
              {n > 0 && <Text style={{ color: on ? "#fff" : colors.inkSoft, fontFamily: fonts.bold, fontSize: 13 }}>{n}</Text>}
            </Press>
          );
        })}
      </View>
      {missing ? (
        <Muted style={{ padding: 24, textAlign: "center" }}>Messaging is almost ready. It switches on once the latest database update is run.</Muted>
      ) : (
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          directionalLockEnabled
          scrollEventThrottle={16}
          onMomentumScrollEnd={(e) => setTab(e.nativeEvent.contentOffset.x > width / 2 ? "requests" : "chats")}
        >
          {TABS.map((t) => (
            <View key={t} style={{ width }}>
              <FlatList
              data={t === "chats" ? chats : requests}
              keyExtractor={(r) => r.conversation_id}
              refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
              ListEmptyComponent={loading ? undefined : (
                <View style={{ alignItems: "center", padding: 40, gap: 10 }}>
                  <MessageCircle size={36} color={colors.inkSoft} />
                  <Text style={[s.semi, { fontSize: 17 }]}>{t === "chats" ? "No messages yet" : "No requests"}</Text>
                  <Muted style={{ textAlign: "center" }}>
                    {t === "requests" ? "When someone new messages you, it shows up here first." : profile?.role === "coach" ? "Message a family from a player's card. You need a verified coach account to start a chat." : profile?.role === "player" ? "Message a college coach from their program's team page. Your parent is included." : "Message a coach from any team page."}
                  </Muted>
                </View>
              )}
              renderItem={({ item: r }) => (
                <Press onPress={() => router.push(`/messages/${r.conversation_id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pressed ? colors.field : colors.paper })}>
                  <Avatar name={r.other_name} coach={r.other_role === "coach"} size={52} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.ink, flexShrink: 1 }}>{r.other_name}</Text>
                      {r.other_role === "coach" && <Muted style={{ fontSize: 13, flexShrink: 1 }} numberOfLines={1}>{r.other_school ? `Coach · ${r.other_school}` : "Coach"}</Muted>}
                      {r.other_verified && <BadgeCheck size={14} color={colors.ink} />}
                    </View>
                    {r.kind === "recruiting" && r.third_name ? (
                  <Muted style={{ fontSize: 12 }} numberOfLines={1}>{profile?.role === "parent" ? `About ${r.third_name}` : `${r.third_name} included`}</Muted>
                ) : null}
                <Text numberOfLines={1} style={{ fontFamily: r.unread ? fonts.bold : fonts.body, color: r.unread ? colors.ink : colors.inkSoft, fontSize: 15 }}>
                      {r.last_sender === me ? "You: " : ""}{previewText(r.last_body)}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 6 }}>
                    <Muted style={{ fontSize: 12 }}>{shortTime(r.last_at)}</Muted>
                    {r.unread && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors.brand }} />}
                  </View>
                </Press>
              )}
            />
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
