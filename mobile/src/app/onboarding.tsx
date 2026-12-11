import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Alert, Pressable, Switch, Text, View } from "react-native";
import { ClipboardList, UserRound, UsersRound } from "lucide-react-native";
import { Button, Field, Muted, Screen, Title, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { colors, fonts, WEB_URL } from "@/lib/constants";
import { friendlyError, supabase } from "@/lib/supabase";

type Role = "parent" | "player" | "coach";

function isAtLeast13(dob: string) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dob.trim());
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2]));
  if (isNaN(d.getTime())) return null;
  const thirteen = new Date(d);
  thirteen.setFullYear(d.getFullYear() + 13);
  return thirteen <= new Date();
}

export default function Onboarding() {
  const { session, refreshProfile } = useAuth();
  const [role, setRole] = useState<Role>("parent");
  const [name, setName] = useState("");
  const [town, setTown] = useState("");
  const [dob, setDob] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!session) return;
    if (role === "player") {
      const ok = isAtLeast13(dob);
      if (ok === null) return Alert.alert("Date of birth", "Enter it as MM/DD/YYYY.");
      if (!ok) {
        return Alert.alert(
          "Ask a parent to sign up",
          "Players under 13 need a parent or guardian to create the account and add them as a player.",
          [{ text: "OK", onPress: () => supabase.auth.signOut() }],
        );
      }
    }
    setBusy(true);
    const { error } = await supabase.from("profiles").insert({
      id: session.user.id, role, display_name: name.trim(), town: town.trim() || null, terms_accepted_at: new Date().toISOString(),
    });
    setBusy(false);
    if (error) return Alert.alert("Couldn't save", friendlyError(error, "Please check your details and try again."));
    await refreshProfile();
    router.replace(role === "coach" ? "/team/new" : "/athlete/new");
  }

  return (
    <Screen>
      <Title>Set up your account</Title>
      <Muted>This takes about a minute.</Muted>
      <View style={{ gap: 8, marginTop: 4 }}>
        <Text style={s.label}>I&apos;m a…</Text>
        {([
          { value: "parent", title: "Parent or guardian", text: "Manage your kid's player card and clips", Icon: UsersRound },
          { value: "player", title: "Player, 13 or older", text: "Run your own player card", Icon: UserRound },
          { value: "coach", title: "Coach or club", text: "Post teams, open spots and tryouts", Icon: ClipboardList },
        ] as const).map(({ value, title, text, Icon }) => {
          const on = role === value;
          return (
            <Pressable key={value} onPress={() => setRole(value)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 18, borderWidth: 2, borderColor: on ? colors.kit : colors.line, backgroundColor: on ? colors.kitWash : colors.paper }}>
              <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: on ? colors.kit : colors.field, alignItems: "center", justifyContent: "center" }}>
                <Icon size={22} color={on ? "#fff" : colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.ink }}>{title}</Text>
                <Muted style={{ fontSize: 14 }}>{text}</Muted>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Field label="Your name" hint="Shown on your comments." value={name} onChangeText={setName} maxLength={60} />
      <Field label="Town" value={town} onChangeText={setTown} placeholder="e.g. Huntington" />
      {role === "player" && (
        <View style={{ gap: 4 }}>
          <Field label="Your date of birth" hint="Only used to confirm you're 13 or older. We don't store it." value={dob} onChangeText={setDob} placeholder="MM/DD/YYYY" keyboardType="numbers-and-punctuation" />
        </View>
      )}
      <View style={{ backgroundColor: colors.paper, borderRadius: 18, padding: 16 }}>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
          <Switch value={accepted} onValueChange={setAccepted} trackColor={{ true: colors.kit }} accessibilityLabel="Accept terms" />
          <Text style={[s.body, { flex: 1, fontSize: 15 }]}>
            I agree to the{" "}
            <Text style={{ color: colors.kit, fontFamily: fonts.semi, textDecorationLine: "underline" }} onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/terms`)}>Terms of Use</Text>
            {" "}and{" "}
            <Text style={{ color: colors.kit, fontFamily: fonts.semi, textDecorationLine: "underline" }} onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/privacy`)}>Privacy Policy</Text>.
            {" "}Pitchside has <Text style={s.bold}>zero tolerance</Text> for objectionable content or abusive users. Violations are removed and accounts banned.
          </Text>
        </View>
      </View>
      <Button title="Continue" onPress={save} loading={busy} disabled={!accepted || !name.trim()} />
      <Pressable onPress={() => supabase.auth.signOut()}><Muted style={{ textAlign: "center" }}>Sign out</Muted></Pressable>
    </Screen>
  );
}
