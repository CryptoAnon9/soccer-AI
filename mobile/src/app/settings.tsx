import { router, useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { Alert, Linking, Pressable, Text, View } from "react-native";
import { Button, Card, Field, Muted, Screen, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { colors, SUPPORT_EMAIL, WEB_URL } from "@/lib/constants";
import { api, supabase } from "@/lib/supabase";

export default function Settings() {
  const { session, profile } = useAuth();
  const [blocked, setBlocked] = useState<{ blocked_id: string; name: string }[]>([]);
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);

  const loadBlocks = useCallback(async () => {
    if (!session) return;
    const { data } = await supabase.from("blocks").select("blocked_id, blocked:profiles!blocks_blocked_id_fkey(display_name)").eq("blocker_id", session.user.id);
     
    setBlocked((data ?? []).map((b: any) => ({ blocked_id: b.blocked_id, name: b.blocked?.display_name ?? "Account" })));
  }, [session]);
  useFocusEffect(useCallback(() => { loadBlocks(); }, [loadBlocks]));

  async function unblock(id: string) {
    await supabase.from("blocks").delete().eq("blocker_id", session!.user.id).eq("blocked_id", id);
    loadBlocks();
  }

  function deleteAccount() {
    Alert.alert("Delete your account?", "This permanently deletes your account, player cards, and every clip and comment you posted. It can't be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete forever",
        style: "destructive",
        onPress: async () => {
          setDeleting(true);
          const res = await api<{ ok?: boolean }>("/api/account/delete", {});
          setDeleting(false);
          if (res.error) return Alert.alert("Couldn't delete", res.error);
          await supabase.auth.signOut();
          router.replace("/");
          Alert.alert("Account deleted", "Your account and content have been removed.");
        },
      },
    ]);
  }

  const open = (path: string) => WebBrowser.openBrowserAsync(`${WEB_URL}${path}`);

  return (
    <Screen>
      {session && (
        <Card>
          <Text style={s.bold}>Blocked accounts</Text>
          {blocked.length === 0 && <Muted>You haven&apos;t blocked anyone.</Muted>}
          {blocked.map((b) => (
            <View key={b.blocked_id} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={s.body}>{b.name}</Text>
              <Pressable onPress={() => unblock(b.blocked_id)} hitSlop={10}><Text style={{ color: colors.pitch, fontWeight: "600" }}>Unblock</Text></Pressable>
            </View>
          ))}
        </Card>
      )}

      <Card>
        <Text style={s.bold}>Help & legal</Text>
        <Pressable onPress={() => open("/support")}><Text style={s.body}>🛟 Contact & safety</Text></Pressable>
        <Pressable onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}><Text style={s.body}>✉️ {SUPPORT_EMAIL}</Text></Pressable>
        <Pressable onPress={() => open("/terms")}><Text style={s.body}>📄 Terms of Use</Text></Pressable>
        <Pressable onPress={() => open("/privacy")}><Text style={s.body}>🔒 Privacy Policy</Text></Pressable>
        {profile?.is_admin && <Pressable onPress={() => open("/admin")}><Text style={[s.body, { color: colors.pitch }]}>🛡️ Moderation queue</Text></Pressable>}
      </Card>

      {session && (
        <>
          <Button title="Sign out" variant="ghost" onPress={async () => { await supabase.auth.signOut(); router.replace("/"); }} />
          <Card style={{ borderColor: "#fecaca" }}>
            <Text style={[s.bold, { color: colors.danger }]}>Delete account</Text>
            <Muted>Permanently removes your account, player cards, clips and comments.</Muted>
            <Field value={confirm} onChangeText={setConfirm} placeholder="Type DELETE to enable" autoCapitalize="characters" />
            <Button title="Delete my account" variant="danger" onPress={deleteAccount} loading={deleting} disabled={confirm.trim().toUpperCase() !== "DELETE"} />
          </Card>
        </>
      )}
    </Screen>
  );
}
