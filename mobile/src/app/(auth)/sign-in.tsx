import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, Text } from "react-native";
import { Button, Field, Muted, Screen, Title, s } from "@/components/ui";
import { colors } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

export default function SignIn() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
      if (error) Alert.alert("Couldn't sign up", error.message);
      else if (!data.session) Alert.alert("Check your email", "Tap the confirmation link, then come back and sign in.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) Alert.alert("Couldn't sign in", error.message);
    }
    setBusy(false);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen>
        <Title>{mode === "signup" ? "Create your account" : "Welcome back"}</Title>
        {mode === "signup" && <Muted>Parents: sign up with your own email. Players under 13 are added to a parent&apos;s account.</Muted>}
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === "signup" ? "new-password" : "current-password"} textContentType={mode === "signup" ? "newPassword" : "password"} placeholder="8+ characters" />
        <Button title={mode === "signup" ? "Sign up" : "Sign in"} onPress={submit} loading={busy} disabled={!email || password.length < 8} />
        <Pressable onPress={() => setMode(mode === "signup" ? "signin" : "signup")}>
          <Text style={[s.body, { color: colors.pitch, textAlign: "center" }]}>
            {mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
          </Text>
        </Pressable>
      </Screen>
    </KeyboardAvoidingView>
  );
}
