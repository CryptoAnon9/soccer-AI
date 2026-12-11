import { Stack, router, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "@/lib/auth";
import { registerForPush } from "@/lib/push";
import { colors } from "@/lib/constants";

function Gate() {
  const { ready, session, profile } = useAuth();
  const segments = useSegments();

  // Route guard: signed-out users can browse the feed/teams; anyone signed in must finish onboarding.
  useEffect(() => {
    if (!ready) return;
    const inOnboarding = segments[0] === "onboarding";
    const inAuth = segments[0] === "(auth)";
    if (session && !profile && !inOnboarding) router.replace("/onboarding");
    else if (session && profile && (inAuth || inOnboarding)) router.replace("/");
  }, [ready, session, profile, segments]);

  useEffect(() => {
    if (session && profile) registerForPush(session.user.id);
  }, [session, profile]);

  // tapping a notification opens the relevant screen
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const url = r.notification.request.content.data?.url as string | undefined;
      if (url?.startsWith("/teams/")) router.push(`/team/${url.split("/")[2]}`);
      else if (url === "/me") router.push("/me");
    });
    return () => sub.remove();
  }, []);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.chalk }}>
        <ActivityIndicator color={colors.pitch} />
      </View>
    );
  }
  return (
    <Stack screenOptions={{ headerTintColor: colors.pitch, headerBackTitle: "Back" }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)/sign-in" options={{ title: "Sign in", presentation: "modal" }} />
      <Stack.Screen name="onboarding" options={{ title: "Set up your account", headerBackVisible: false, gestureEnabled: false }} />
      <Stack.Screen name="comments/[postId]" options={{ title: "Comments", presentation: "modal" }} />
      <Stack.Screen name="athlete/[id]" options={{ title: "" }} />
      <Stack.Screen name="athlete/new" options={{ title: "Player card" }} />
      <Stack.Screen name="team/[id]" options={{ title: "" }} />
      <Stack.Screen name="team/new" options={{ title: "Add a team" }} />
      <Stack.Screen name="settings" options={{ title: "Settings" }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Gate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
