import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Button, Field, Heading, Muted, Panel, s } from "@/components/ui";
import { colors } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

type Link = { player_id: string; parent_id: string; other_name: string | null; status: "pending" | "accepted"; i_am: "player" | "parent" };
const msg = (e: { message: string }) => e.message.replace(/^.*?: /, "");

/** Teen: link a parent (included in every college coach chat). Parent: accept or remove linked teens. */
export default function ParentLink({ role }: { role: "player" | "parent" | "coach" }) {
  const [links, setLinks] = useState<Link[] | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("my_guardian_links");
    setLinks(error ? null : ((data as Link[]) ?? []));
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (role === "coach" || links === null) return null;

  if (role === "player") {
    const mine = links[0];
    return (
      <>
        <Heading style={{ marginTop: 10 }}>Your parent</Heading>
        <Panel style={{ padding: 14, gap: 10 }}>
          {mine?.status === "accepted" ? (
            <>
              <Text style={s.body}><Text style={s.bold}>{mine.other_name}</Text> is linked. They&apos;re included in every message with college coaches.</Text>
              <Button title="Remove link" variant="ghost" onPress={() => Alert.alert("Remove your parent link?", "College coaches won't be able to message you until you link a parent again.", [
                { text: "Cancel", style: "cancel" },
                { text: "Remove", style: "destructive", onPress: async () => { await supabase.rpc("remove_guardian_link", { other: null }); load(); } },
              ])} />
            </>
          ) : (
            <>
              <Muted>College coaches can message you once a parent is linked. They&apos;re included in every chat. Your parent needs their own account set up as a parent.</Muted>
              {mine?.status === "pending" && <Text style={s.semi}>Request sent. Waiting for your parent to accept.</Text>}
              {sent && !mine && <Muted>If that email belongs to a parent account, they&apos;ll get a request. Check the spelling, or ask them to sign up as a parent first.</Muted>}
              <Field label="Parent's email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
              <Button title={mine ? "Send again" : "Send request"} loading={busy} disabled={!email.includes("@")} onPress={async () => {
                setBusy(true);
                const { error } = await supabase.rpc("link_parent", { parent_email: email.trim() });
                setBusy(false);
                if (error) return Alert.alert("Couldn't send", msg(error));
                setSent(true); setEmail(""); load();
              }} />
            </>
          )}
        </Panel>
      </>
    );
  }

  if (!links.length) return null;
  return (
    <>
      <Heading style={{ marginTop: 10 }}>Linked teens</Heading>
      <Muted>You&apos;re included in every message between these players and college coaches.</Muted>
      <Panel>
        {links.map((l, i) => (
          <View key={l.player_id} style={[{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12 }, i > 0 && s.row]}>
            <Text style={[s.body, { flex: 1 }]}><Text style={s.bold}>{l.other_name}</Text>{l.status === "pending" ? " wants to link you as their parent" : ""}</Text>
            {l.status === "pending" ? (
              <View style={{ flexDirection: "row", gap: 14 }}>
                <Pressable hitSlop={8} onPress={async () => { await supabase.rpc("respond_guardian_link", { player: l.player_id, accept: false }); load(); }}><Text style={[s.semi, { color: colors.inkSoft }]}>Decline</Text></Pressable>
                <Pressable hitSlop={8} onPress={async () => { await supabase.rpc("respond_guardian_link", { player: l.player_id, accept: true }); load(); }}><Text style={[s.bold, { color: colors.kit }]}>Accept</Text></Pressable>
              </View>
            ) : (
              <Pressable hitSlop={8} onPress={async () => { await supabase.rpc("remove_guardian_link", { other: l.player_id }); load(); }}><Text style={[s.semi, { color: colors.kit }]}>Remove</Text></Pressable>
            )}
          </View>
        ))}
      </Panel>
    </>
  );
}
