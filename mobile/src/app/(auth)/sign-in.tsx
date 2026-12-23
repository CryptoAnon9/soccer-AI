import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { Mark } from "@/components/Logo";
import { Button, Field, Muted, Screen, Title, s, Press } from "@/components/ui";
import { colors, WEB_URL } from "@/lib/constants";
import { authError, supabase } from "@/lib/supabase";

export default function SignIn() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
      if (error) Alert.alert("Couldn't sign up", authError(error.message));
      else if (!data.session) Alert.alert("Check your email", "Tap the confirmation link, then come back and sign in.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) Alert.alert("Couldn't sign in", authError(error.message));
    }
    setBusy(false);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen>
        <View style={{ alignItems: "center", gap: 14, marginTop: 8, marginBottom: 4 }}>
          <Mark size={52} />
          <Title style={{ textAlign: "center" }}>{mode === "signup" ? "Create your account" : "Welcome back"}</Title>
        </View>
        {mode === "signup" && <Muted style={{ textAlign: "center" }}>Parents, sign up with your own email. Players under 13 are added to a parent&apos;s account.</Muted>}
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === "signup" ? "new-password" : "current-password"} textContentType={mode === "signup" ? "newPassword" : "password"} hint={mode === "signup" ? "At least 8 characters." : undefined} />
        {mode === "signin" && (
          <Press onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/forgot-password`)} style={{ alignSelf: "flex-end" }} hitSlop={8}>
            <Text style={[s.semi, { color: colors.kit, fontSize: 14 }]}>Forgot password?</Text>
          </Press>
        )}
        <Button title={mode === "signup" ? "Create account" : "Sign in"} onPress={submit} loading={busy} disabled={!email || password.length < 8} />
        <Press onPress={() => setMode(mode === "signup" ? "signin" : "signup")}>
          <Text style={[s.semi, { color: colors.kit, textAlign: "center", fontSize: 15, marginTop: 4 }]}>
            {mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
          </Text>
        </Press>
      </Screen>
    </KeyboardAvoidingView>
  );
}
