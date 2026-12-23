import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { BadgeCheck, MoreHorizontal, Send, X } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Avatar from "@/components/Avatar";
import ClipShareCard from "@/components/ClipShareCard";
import { clipLink } from "@/lib/clipLinks";
import { Button, Muted, s, Press } from "@/components/ui";
import { pagesFor } from "@/lib/people";
import { useDraft } from "@/lib/useDraft";
import { useAuth } from "@/lib/auth";
import { ageGroup, athleteName, colors, fonts } from "@/lib/constants";
import { loadCards, shortTime, type Cards, type ChatPerson, type ConversationRow, type Message } from "@/lib/messages";
import { blockUser, reportContent } from "@/lib/safety";
import { supabase } from "@/lib/supabase";

const dayLabel = (iso: string) => {
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
};

export default function Chat() {
  const { id, athlete, team } = useLocalSearchParams<{ id: string; athlete?: string; team?: string }>();
  const { session } = useAuth();
  const me = session?.user.id ?? "";
  const [conv, setConv] = useState<ConversationRow | null | undefined>(undefined);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [cards, setCards] = useState<Cards>({ athletes: {}, teams: {} });
  const [about, setAbout] = useState<{ athlete: string | null; team: string | null }>({ athlete: athlete ?? null, team: team ?? null });
  const [text, setText] = useDraft(`msg:${id}`);
  const [otherPage, setOtherPage] = useState<string | null>(null);
  const otherId = conv?.other_id;
  useEffect(() => { if (otherId) pagesFor([otherId]).then((m) => setOtherPage(m.get(otherId) ?? null)); }, [otherId]);
  const [busy, setBusy] = useState(false);
  const [people, setPeople] = useState<ChatPerson[]>([]);
  const list = useRef<FlatList<Message>>(null);
  const tmp = useRef(-1);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc("my_conversations", { include_declined: true });
    const c = ((data as ConversationRow[]) ?? []).find((r) => r.conversation_id === id) ?? null;
    setConv(c);
    if (!c) return;
    const { data: m } = await supabase.from("messages").select("*").eq("conversation_id", id).order("created_at", { ascending: false }).limit(200);
    const rows = ((m as Message[]) ?? []).reverse();
    setMsgs(rows);
    const [nc, pp] = await Promise.all([
      loadCards(rows, { athlete: athlete ?? null, team: team ?? null }),
      supabase.rpc("conversation_people", { conv: id }), // migration 0012
    ]);
    setCards(nc);
    setPeople(((pp.data as ChatPerson[]) ?? []));
    supabase.rpc("mark_conversation_read", { conv: id }).then(() => {});
  }, [id, athlete, team]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // live updates for this chat
  useEffect(() => {
    const ch = supabase
      .channel(`chat-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, async (p) => {
        const m = p.new as Message;
        setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
        if (m.athlete_id || m.team_id) loadCards([m]).then((nc) => setCards((c) => ({ athletes: { ...c.athletes, ...nc.athletes }, teams: { ...c.teams, ...nc.teams } })));
        if (m.sender_id !== me) supabase.rpc("mark_conversation_read", { conv: id }).then(() => {});
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, me]);

  async function send(retry?: Message) {
    const body = retry?.body ?? text.trim();
    if (!body || busy) return;
    const a = retry ? retry.athlete_id : about.athlete, t = retry ? retry.team_id : about.team;
    const temp: Message = { id: retry?.id ?? tmp.current--, conversation_id: id, sender_id: me, body, athlete_id: a, team_id: t, created_at: new Date().toISOString(), pending: true };
    setMsgs((cur) => (retry ? cur.map((x) => (x.id === retry.id ? temp : x)) : [...cur, temp]));
    if (!retry) { setText(""); setAbout({ athlete: null, team: null }); }
    setBusy(true);
    const { data, error } = await supabase.rpc("send_message", { conv: id, body, p_athlete: a, p_team: t });
    setBusy(false);
    if (error) {
      setMsgs((cur) => cur.map((x) => (x.id === temp.id ? { ...temp, pending: false, failed: true } : x)));
      return Alert.alert("Message not sent", error.message.replace(/^.*?: /, ""));
    }
    setMsgs((cur) => {
      const realId = typeof data === "number" ? data : undefined;
      const without = cur.filter((x) => x.id !== temp.id && x.id !== realId);
      return [...without, { ...temp, id: realId ?? temp.id, pending: false }].sort((x, y) => x.created_at.localeCompare(y.created_at));
    });
    if (conv?.status !== "accepted") load();
  }

  async function respond(accept: boolean) {
    await supabase.rpc("respond_to_request", { conv: id, accept });
    if (accept) load(); else router.back();
  }

  function menu() {
    if (!conv) return;
    Alert.alert(conv.other_name, undefined, [
      { text: `Block ${conv.other_name}`, style: "destructive", onPress: () => blockUser(conv.other_id, me, conv.other_name, () => router.back()) },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  if (conv === undefined) return <ActivityIndicator style={{ marginTop: 80 }} color={colors.ink} />;
  if (conv === null) {
    return (
      <View style={{ flex: 1, padding: 24, gap: 8, backgroundColor: colors.paper }}>
        <Stack.Screen options={{ title: "" }} />
        <Text style={s.heading}>Chat not available</Text>
        <Muted>This conversation was removed, or one of you blocked the other.</Muted>
      </View>
    );
  }

  const isRequest = conv.status !== "accepted" && msgs.length > 0 && msgs.every((m) => m.sender_id !== me);
  const group = conv.kind === "recruiting";
  const meRole = people.find((p) => p.user_id === me)?.role;
  const nameOf = (uid: string) => people.find((p) => p.user_id === uid)?.display_name ?? "";
  const roleLabel = conv.other_role === "coach" ? (conv.other_school ? `Coach · ${conv.other_school}` : "Coach") : conv.other_role === "player" ? "Player" : "Parent";

  const Card = ({ m, mine }: { m: { athlete_id: string | null; team_id: string | null }; mine?: boolean }) => {
    const a = m.athlete_id ? cards.athletes[m.athlete_id] : null;
    const t = m.team_id ? cards.teams[m.team_id] : null;
    if (!a && !t) return null;
    return (
      <Press onPress={() => router.push(a ? `/athlete/${a.id}` : `/team/${t.id}`)} style={{ backgroundColor: mine ? "#2a2a2a" : colors.paper, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7, marginBottom: 6 }}>
        <Text style={{ fontFamily: fonts.body, fontSize: 13, color: mine ? "#ccc" : colors.inkSoft }}>
          About <Text style={{ fontFamily: fonts.bold, color: mine ? "#fff" : colors.ink }}>{a ? athleteName(a) : `${t.club_name} ${t.team_name}`}</Text>
          {a ? ` · ${ageGroup(a.birth_year)}${a.positions?.length ? ` · ${a.positions.join("/")}` : ""}` : ""}
        </Text>
      </Press>
    );
  };

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{
        headerTitle: () => (
          <Press disabled={!otherPage} onPress={() => otherPage && router.push(otherPage as never)} accessibilityLabel={otherPage ? `Open ${conv.other_name}'s page` : undefined}
            style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Avatar name={conv.other_name} coach={conv.other_role === "coach"} size={34} />
            <View>
              <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.ink }}>{conv.other_name}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Muted style={{ fontSize: 12 }} numberOfLines={1}>{roleLabel}</Muted>
                {conv.other_verified && <><BadgeCheck size={12} color={colors.inkSoft} /><Muted style={{ fontSize: 12 }}>Verified</Muted></>}
              </View>
              {group && conv.third_name ? <Muted style={{ fontSize: 12, fontFamily: fonts.semi }} numberOfLines={1}>{meRole === "parent" ? `About ${conv.third_name}` : `${conv.third_name} (parent) included`}</Muted> : null}
            </View>
          </Press>
        ),
        headerRight: () => <Press onPress={menu} hitSlop={12} accessibilityLabel="More"><MoreHorizontal size={24} color={colors.ink} /></Press>,
      }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={100}>
        <FlatList
          ref={list}
          data={msgs}
          keyExtractor={(m) => String(m.id)}
          contentContainerStyle={{ padding: 12, gap: 3 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListHeaderComponent={
            <View style={{ alignItems: "center", gap: 6, paddingVertical: 16 }}>
              <Avatar name={conv.other_name} coach={conv.other_role === "coach"} size={64} />
              <Text style={[s.semi, { fontSize: 16 }]}>{conv.other_name}</Text>
              <Muted style={{ fontSize: 13, textAlign: "center", maxWidth: 300 }}>
                {group
                  ? `Recruiting chat. ${people.length ? people.map((p) => (p.user_id === me ? "you" : p.display_name)).join(", ") : "A parent is included"}: everyone here sees every message. Report anything that feels off.`
                  : "Keep it about the game. Never share a player's address or school, and report anything that feels off."}
              </Muted>
            </View>
          }
          renderItem={({ item: m, index: i }) => {
            const mine = m.sender_id === me;
            const prev = msgs[i - 1], next = msgs[i + 1];
            const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
            const firstOfGroup = !prev || prev.sender_id !== m.sender_id || newDay;
            const clip = clipLink(m.body);
            const report = () => !mine && m.id > 0 && Alert.alert("Message", undefined, [
              { text: "Report this message", style: "destructive", onPress: () => reportContent({ messageId: m.id }, me) },
              { text: "Cancel", style: "cancel" },
            ]);
            const lastOfGroup = !next || next.sender_id !== m.sender_id || new Date(next.created_at).getTime() - new Date(m.created_at).getTime() > 5 * 60e3;
            return (
              <View>
                {newDay && <Muted style={{ textAlign: "center", fontSize: 12, fontFamily: fonts.semi, marginVertical: 10 }}>{dayLabel(m.created_at)}</Muted>}
                {group && !mine && firstOfGroup && nameOf(m.sender_id) ? <Muted style={{ fontSize: 12, fontFamily: fonts.semi, marginLeft: 12, marginBottom: 3 }}>{nameOf(m.sender_id)}</Muted> : null}
                {/* A shared clip shows as a card (tap to watch); any note sent with it shows as a bubble below. */}
                {clip ? <ClipShareCard id={clip.id} mine={mine} onLongPress={report} /> : null}
                {!clip || clip.rest || m.athlete_id || m.team_id ? (
                <Press
                  onLongPress={report}
                  onPress={() => m.failed && send(m)}
                  style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "80%", backgroundColor: mine ? colors.ink : colors.field, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, opacity: m.pending ? 0.6 : 1, marginTop: clip ? 4 : 0 }}
                >
                  <Card m={m} mine={mine} />
                  <Text style={{ color: mine ? "#fff" : colors.ink, fontFamily: fonts.body, fontSize: 16, lineHeight: 22 }}>{clip ? clip.rest : m.body}</Text>
                </Press>
                ) : null}
                {m.failed ? (
                  <Text style={{ alignSelf: "flex-end", color: colors.red, fontFamily: fonts.semi, fontSize: 12, marginTop: 2 }}>Not sent. Tap to retry.</Text>
                ) : lastOfGroup ? (
                  <Muted style={{ alignSelf: mine ? "flex-end" : "flex-start", fontSize: 11, marginTop: 2, marginHorizontal: 4, marginBottom: 6 }}>{m.pending ? "Sending…" : shortTime(m.created_at).includes(":") ? shortTime(m.created_at) : new Date(m.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</Muted>
                ) : null}
              </View>
            );
          }}
        />
        {isRequest ? (
          <View style={{ borderTopWidth: 1, borderColor: colors.line, padding: 16, gap: 10, alignItems: "center" }}>
            <Text style={[s.semi, { fontSize: 16 }]}>{conv.other_name} wants to message you</Text>
            <Muted style={{ textAlign: "center", fontSize: 13 }}>
              {group && conv.third_name ? (meRole === "parent" ? `This is about ${conv.third_name}, and you're included. ` : `${conv.third_name} is included. `) : ""}
              They won&apos;t know you&apos;ve seen this unless you accept or reply. Declining hides it quietly.
            </Muted>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button title="Decline" variant="ghost" onPress={() => respond(false)} style={{ minWidth: 120 }} />
              <Button title="Accept" onPress={() => respond(true)} style={{ minWidth: 120 }} />
            </View>
          </View>
        ) : (
          <View style={{ borderTopWidth: 1, borderColor: colors.line, padding: 10, gap: 6 }}>
            {(about.athlete || about.team) && (
              <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6, backgroundColor: colors.field, borderRadius: 999, paddingLeft: 12, paddingRight: 6, paddingVertical: 4 }}>
                <Muted style={{ fontSize: 13 }}>About {about.athlete && cards.athletes[about.athlete] ? athleteName(cards.athletes[about.athlete]) : about.team && cards.teams[about.team] ? `${cards.teams[about.team].club_name} ${cards.teams[about.team].team_name}` : "…"}</Muted>
                <Press onPress={() => setAbout({ athlete: null, team: null })} hitSlop={8} accessibilityLabel="Remove"><X size={14} color={colors.inkSoft} /></Press>
              </View>
            )}
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
              <TextInput
                value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={colors.inkSoft} multiline maxLength={2000}
                style={{ flex: 1, maxHeight: 120, backgroundColor: colors.field, borderRadius: 22, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontFamily: fonts.body, fontSize: 16, color: colors.ink }}
              />
              <Press onPress={() => send()} disabled={!text.trim()} accessibilityLabel="Send" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? colors.ink : colors.line, alignItems: "center", justifyContent: "center" }}>
                <Send size={19} color="#fff" />
              </Press>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
