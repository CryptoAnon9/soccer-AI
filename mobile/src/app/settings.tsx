import { clearDrafts } from "@/lib/useDraft";
import { router, useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { ChevronRight, FileText, LifeBuoy, Lock, LogOut, Mail, ShieldCheck, type LucideIcon } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Alert, Linking, Switch, Text, View } from "react-native";
import ParentLink from "@/components/ParentLink";
import { Button, Field, Heading, Muted, Panel, Screen, s, Press } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { colors, SUPPORT_EMAIL, WEB_URL } from "@/lib/constants";
import { api, friendlyError, supabase } from "@/lib/supabase";

function Row({ icon: Icon, label, onPress, first }: { icon: LucideIcon; label: string; onPress: () => void; first?: boolean }) {
  return (
    <Press onPress={onPress} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 15, backgroundColor: pressed ? colors.field : colors.paper }, !first && s.row]}>
      <Icon size={20} color={colors.inkSoft} />
      <Text style={[s.semi, { flex: 1, fontSize: 16 }]}>{label}</Text>
      <ChevronRight size={20} color={colors.inkSoft} />
    </Press>
  );
}

export default function Settings() {
  const { session, profile, refreshProfile } = useAuth();
  const [blocked, setBlocked] = useState<{ blocked_id: string; name: string }[]>([]);
  const [confirm, setConfirm] = useState("");
  const [emailOn, setEmailOn] = useState(true);
  const [clipAlerts, setClipAlertsState] = useState<boolean | null>(null); // null: before migration 0020
  const [name, setName] = useState(profile?.display_name ?? "");
  const [town, setTown] = useState(profile?.town ?? "");
  const [savingName, setSavingName] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadBlocks = useCallback(async () => {
    if (!session) return;
    const { data } = await supabase.from("blocks").select("blocked_id, blocked:profiles!blocks_blocked_id_fkey(display_name)").eq("blocker_id", session.user.id);
     
    setBlocked((data ?? []).map((b: any) => ({ blocked_id: b.blocked_id, name: b.blocked?.display_name ?? "Account" })));
  }, [session]);
  useFocusEffect(useCallback(() => {
    loadBlocks();
    // "*" so this works before migration 0020 adds clip_alerts.
    if (session) supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle().then(({ data }) => {
      setEmailOn(data?.email_notifications ?? true);
      setClipAlertsState(data && "clip_alerts" in data ? !!data.clip_alerts : null);
    });
  }, [loadBlocks, session]));

  async function toggleClipAlerts(on: boolean) {
    setClipAlertsState(on);
    await supabase.from("profiles").update({ clip_alerts: on }).eq("id", session!.user.id);
  }
  async function toggleEmail(on: boolean) {
    setEmailOn(on);
    await supabase.from("profiles").update({ email_notifications: on }).eq("id", session!.user.id);
  }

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
          if (res.error) return Alert.alert("Couldn't delete your account", res.error);
          await supabase.auth.signOut();
          router.replace("/");
          Alert.alert("Account deleted", "Your account and everything you posted have been removed.");
        },
      },
    ]);
  }

  const open = (path: string) => WebBrowser.openBrowserAsync(`${WEB_URL}${path}`);
  const rows: { icon: LucideIcon; label: string; onPress: () => void }[] = [
    ...(profile?.is_admin ? [{ icon: ShieldCheck, label: "Moderation queue", onPress: () => open("/admin") }] : []),
    { icon: LifeBuoy, label: "Contact and safety", onPress: () => open("/support") },
    { icon: Mail, label: SUPPORT_EMAIL, onPress: () => Linking.openURL(`mailto:${SUPPORT_EMAIL}`) },
    { icon: FileText, label: "Terms of Use", onPress: () => open("/terms") },
    { icon: Lock, label: "Privacy Policy", onPress: () => open("/privacy") },
  ];

  return (
    <Screen edges={[]}>
      <Panel>{rows.map((r, i) => <Row key={r.label} {...r} first={i === 0} />)}</Panel>

      {session && (
        <>
          <Panel style={{ padding: 14, gap: 10 }}>
            <Field label="Your name" value={name} onChangeText={setName} maxLength={60} />
            <Field label="Town" value={town} onChangeText={setTown} maxLength={80} />
            <Button title="Save" variant="ghost" loading={savingName} disabled={!name.trim()} onPress={async () => {
              setSavingName(true);
              const { error } = await supabase.from("profiles").update({ display_name: name.trim(), town: town.trim() || null }).eq("id", session.user.id);
              setSavingName(false);
              if (error) Alert.alert("Couldn't save", friendlyError(error, "Try again."));
              else { await refreshProfile(); Alert.alert("Saved"); }
            }} />
          </Panel>
          <Panel>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={[s.semi, { fontSize: 16 }]}>Email alerts</Text>
                <Muted style={{ fontSize: 13 }}>When a coach replies or a family sends interest</Muted>
              </View>
              <Switch value={emailOn} onValueChange={toggleEmail} trackColor={{ true: colors.kit }} />
            </View>
            {clipAlerts !== null && (
              <View style={[{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }, s.row]}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.semi, { fontSize: 16 }]}>New clip alerts</Text>
                  <Muted style={{ fontSize: 13 }}>When a player you follow or a teammate posts. At most one per player every 12 hours</Muted>
                </View>
                <Switch value={clipAlerts} onValueChange={toggleClipAlerts} trackColor={{ true: colors.kit }} />
              </View>
            )}
          </Panel>
          {profile && <ParentLink role={profile.role} />}
          <Heading style={{ marginTop: 10 }}>Blocked accounts</Heading>
          {blocked.length === 0 ? <Muted>You haven&apos;t blocked anyone.</Muted> : (
            <Panel>
              {blocked.map((b, i) => (
                <View key={b.blocked_id} style={[{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingVertical: 13 }, i > 0 && s.row]}>
                  <Text style={s.body}>{b.name}</Text>
                  <Press onPress={() => unblock(b.blocked_id)} hitSlop={10}><Text style={[s.semi, { color: colors.kit }]}>Unblock</Text></Press>
                </View>
              ))}
            </Panel>
          )}

          <Button title="Sign out" icon={LogOut} variant="ghost" style={{ marginTop: 10 }} onPress={async () => { await clearDrafts(); await supabase.auth.signOut(); router.replace("/"); }} />

          <View style={{ gap: 10, marginTop: 14, padding: 16, borderRadius: 18, borderWidth: 1.5, borderColor: "#f3b5ba", backgroundColor: colors.paper }}>
            <Text style={[s.bold, { color: colors.red, fontSize: 17 }]}>Delete account</Text>
            <Muted>Permanently removes your account, player cards, clips and comments.</Muted>
            <Field value={confirm} onChangeText={setConfirm} placeholder="Type DELETE to continue" autoCapitalize="characters" />
            <Button title="Delete my account" variant="danger" onPress={deleteAccount} loading={deleting} disabled={confirm.trim().toUpperCase() !== "DELETE"} />
          </View>
        </>
      )}
    </Screen>
  );
}
