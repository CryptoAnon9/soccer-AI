import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, View } from "react-native";
import Avatar from "@/components/Avatar";
import { Body, Button, Field, Heading, Muted, Notice, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { colors } from "@/lib/constants";
import { messagingMissing, type ConversationRow } from "@/lib/messages";
import { supabase } from "@/lib/supabase";

export default function NewMessage() {
  const { to, athlete, team } = useLocalSearchParams<{ to: string; athlete?: string; team?: string }>();
  const [other, setOther] = useState<{ display_name: string; role: string } | null>(null);
  const [blocked, setBlocked] = useState<string | null | undefined>(undefined);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const { profile } = useAuth();
  const recruiting = profile?.role === "player" || other?.role === "player";
  const ctx = `${athlete ? `&athlete=${athlete}` : ""}${team ? `&team=${team}` : ""}`.replace(/^&/, "?");

  useEffect(() => {
    (async () => {
      // already talking? go straight to that chat
      const { data: convs, error } = await supabase.rpc("my_conversations", { include_declined: true });
      if (messagingMissing(error)) return setBlocked("Messaging is almost ready. It switches on once the latest database update is run.");
      const existing = ((convs as ConversationRow[]) ?? []).find((c) => c.other_id === to);
      if (existing) return router.replace(`/messages/${existing.conversation_id}${ctx}`);
      const [{ data: p }, { data: reason }] = await Promise.all([
        supabase.from("profiles").select("display_name, role").eq("id", to).maybeSingle(),
        supabase.rpc("message_block_reason", { other: to }),
      ]);
      setOther(p);
      setBlocked((reason as string | null) ?? null);
    })();
  }, [to, ctx]);

  async function start() {
    if (!body.trim()) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("start_conversation", { other: to, body: body.trim(), p_athlete: athlete ?? null, p_team: team ?? null });
    setBusy(false);
    if (error) return Alert.alert("Couldn't send", error.message.replace(/^.*?: /, ""));
    router.replace(`/messages/${data}`);
  }

  if (blocked === undefined) return <ActivityIndicator style={{ marginTop: 80 }} color={colors.ink} />;
  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: "New message" }} />
      {other && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar name={other.display_name} coach={other.role === "coach"} />
          <View><Heading>{other.display_name}</Heading><Muted>{other.role === "coach" ? "Coach" : other.role === "player" ? "Player" : "Parent"}</Muted></View>
        </View>
      )}
      {blocked ? (
        <Notice>{blocked}</Notice>
      ) : (
        <>
          <Field value={body} onChangeText={setBody} placeholder={profile?.role === "player" ? "Introduce yourself: position, class year, club team, highlights." : other?.role === "coach" ? "Ask about the team, tryouts, or open spots." : other?.role === "player" ? "Introduce yourself and your program." : "Introduce yourself and your team."} multiline maxLength={2000} style={{ minHeight: 120, textAlignVertical: "top" }} />
          <Button title="Send" onPress={start} loading={busy} disabled={!body.trim()} />
          <Body style={{ color: colors.inkSoft, fontSize: 14 }}>
            {recruiting
              ? "This is a recruiting chat. The player's linked parent is added automatically and sees every message. It arrives as a request until it's accepted."
              : "They'll get it as a message request. Keep it about soccer, and never share a player's address or school."}
          </Body>
        </>
      )}
    </Screen>
  );
}
