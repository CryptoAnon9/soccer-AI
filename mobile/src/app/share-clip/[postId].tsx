import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { Check, Send, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Share, Text, TextInput, View } from "react-native";
import Avatar from "@/components/Avatar";
import { Muted, Press, s } from "@/components/ui";
import { colors, fonts, WEB_URL } from "@/lib/constants";
import type { ConversationRow } from "@/lib/messages";
import { supabase } from "@/lib/supabase";

/** Send a clip to people you already chat with (with an optional note), or share it elsewhere. */
export default function ShareClip() {
  const { postId, title } = useLocalSearchParams<{ postId: string; title?: string }>();
  const url = `${WEB_URL}/clips/${postId}`;
  const [chats, setChats] = useState<ConversationRow[] | null>(null);
  const [q, setQ] = useState("");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<Record<string, "sending" | "sent" | "error">>({});

  useEffect(() => {
    supabase.rpc("my_conversations").then(({ data }) => setChats(((data ?? []) as ConversationRow[]).filter((c) => c.status === "accepted")));
  }, []);

  async function sendTo(c: ConversationRow) {
    if (sent[c.conversation_id]) return;
    setSent((x) => ({ ...x, [c.conversation_id]: "sending" }));
    const body = note.trim() ? `${note.trim()}\n${url}` : url;
    const { error } = await supabase.rpc("send_message", { conv: c.conversation_id, body, p_athlete: null, p_team: null });
    if (!error) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setSent((x) => ({ ...x, [c.conversation_id]: error ? "error" : "sent" }));
  }

  const shown = (chats ?? []).filter((c) => c.other_name.toLowerCase().includes(q.trim().toLowerCase()));
  const field = { backgroundColor: colors.field, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontFamily: fonts.body, fontSize: 16, color: colors.ink };

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 20, paddingRight: 10, paddingTop: 18, paddingBottom: 8 }}>
        <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 22, color: colors.ink }}>Share</Text>
        <Press onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close" style={{ padding: 8 }}><X size={22} color={colors.ink} /></Press>
      </View>
      <View style={{ paddingHorizontal: 16, gap: 8, paddingBottom: 8 }}>
        <TextInput value={q} onChangeText={setQ} placeholder="Search your chats" placeholderTextColor={colors.inkSoft} style={field} />
        <TextInput value={note} onChangeText={setNote} placeholder="Add a note (optional)" placeholderTextColor={colors.inkSoft} maxLength={500} style={field} />
      </View>
      {chats === null ? (
        <ActivityIndicator color={colors.ink} style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(c) => c.conversation_id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Muted style={{ textAlign: "center", padding: 24 }}>{chats.length ? "No chats match." : "No chats yet. Message a coach or family first, then you can send clips here."}</Muted>}
          renderItem={({ item: c }) => {
            const st = sent[c.conversation_id];
            return (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 }}>
                <Avatar name={c.other_name} coach={c.other_role === "coach"} size={44} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={s.bold}>{c.other_name}</Text>
                  <Muted style={{ fontSize: 12 }} numberOfLines={1}>{c.other_role === "coach" ? (c.other_school ? `Coach · ${c.other_school}` : "Coach") : c.other_role === "player" ? "Player" : "Parent"}{c.kind === "recruiting" && c.third_name ? ` · ${c.third_name} included` : ""}</Muted>
                </View>
                <Press onPress={() => sendTo(c)} disabled={st === "sending" || st === "sent"}
                  style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: st === "sent" ? colors.field : colors.ink }}>
                  {st === "sent" ? <Check size={15} color={colors.ink} /> : <Send size={14} color="#fff" />}
                  <Text style={{ fontFamily: fonts.semi, color: st === "sent" ? colors.ink : "#fff" }}>{st === "sent" ? "Sent" : st === "sending" ? "Sending…" : st === "error" ? "Retry" : "Send"}</Text>
                </Press>
              </View>
            );
          }}
        />
      )}
      <View style={{ borderTopWidth: 1, borderColor: colors.line, padding: 14, paddingBottom: 28 }}>
        <Press onPress={() => Share.share({ message: `${title ?? "A clip"} on Pitchside: ${url}`, url })}
          style={{ alignItems: "center", paddingVertical: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.line }}>
          <Text style={s.semi}>Share elsewhere…</Text>
        </Press>
      </View>
    </View>
  );
}
