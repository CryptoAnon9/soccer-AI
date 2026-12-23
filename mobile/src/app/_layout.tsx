import { Stack, router, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { BigShouldersDisplay_800ExtraBold, BigShouldersDisplay_900Black } from "@expo-google-fonts/big-shoulders-display";
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold } from "@expo-google-fonts/figtree";
import { AuthProvider, useAuth } from "@/lib/auth";
import { Sentry } from "@/lib/sentry";
import { registerForPush } from "@/lib/push";
import { colors, fonts } from "@/lib/constants";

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
      else if (url?.startsWith("/clips/")) router.push(`/clip/${url.split("/")[2]}`);
      else if (url?.startsWith("/reels/")) router.push(`/reel-watch/${url.split("/")[2]}`);
      else if (url?.startsWith("/athletes/") && url.endsWith("/reel")) router.push(`/reel/${url.split("/")[2]}`);
      else if (url?.startsWith("/athletes/")) router.push(`/athlete/${url.split("/")[2]}`);
      else if (url === "/me") router.push("/me");
      else if (url === "/activity") router.push("/activity");
      else if (url === "/offers") router.push("/offers");
      else if (url?.startsWith("/messages")) router.push(url as never);
    });
    return () => sub.remove();
  }, []);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.field }}>
        <ActivityIndicator color={colors.kit} />
      </View>
    );
  }
  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.kit,
        headerBackTitle: "Back",
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.field },
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 22, color: colors.ink },
        contentStyle: { backgroundColor: colors.field },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)/sign-in" options={{ title: "", presentation: "modal" }} />
      <Stack.Screen name="onboarding" options={{ title: "Set up your account", headerBackVisible: false, gestureEnabled: false }} />
      {/* A real bottom sheet: covers ~3/4 of the screen over the clip, swipe down to close
          (iPhone and Android), grows to full height when you scroll the comments up. */}
      <Stack.Screen name="clip/[id]" options={{ headerShown: false }} />
      <Stack.Screen
        name="share-clip/[postId]"
        options={{ title: "Share", presentation: "formSheet", headerShown: false, sheetAllowedDetents: [0.7, 1], sheetGrabberVisible: true, sheetCornerRadius: 22 }}
      />
      <Stack.Screen
        name="comments/[postId]"
        options={{
          title: "Comments",
          presentation: "formSheet",
          headerShown: false,
          sheetAllowedDetents: [0.75, 1],
          sheetGrabberVisible: true,
          sheetCornerRadius: 22,
          gestureEnabled: true,
        }}
      />
      <Stack.Screen name="athlete/[id]" options={{ title: "" }} />
      <Stack.Screen name="athlete/new" options={{ title: "Player card" }} />
      <Stack.Screen name="team/[id]" options={{ title: "" }} />
      <Stack.Screen name="team/new" options={{ title: "Add a team" }} />
      <Stack.Screen name="settings" options={{ title: "Settings" }} />
      <Stack.Screen name="activity" options={{ title: "Activity" }} />
      <Stack.Screen name="messages/index" options={{ title: "Messages" }} />
      <Stack.Screen name="messages/[id]" options={{ title: "" }} />
      <Stack.Screen name="messages/new" options={{ title: "New message" }} />
      <Stack.Screen name="search" options={{ title: "Search" }} />
      <Stack.Screen name="colleges" options={{ title: "College programs" }} />
      <Stack.Screen name="shortlist" options={{ title: "Your shortlist" }} />
      <Stack.Screen name="saved" options={{ title: "Saved" }} />
      <Stack.Screen name="offers" options={{ title: "Clips from coaches" }} />
      <Stack.Screen name="join/index" options={{ title: "Join a team" }} />
      <Stack.Screen name="reel/[athleteId]" options={{ title: "Highlight reel" }} />
      <Stack.Screen name="reel-watch/[id]" options={{ title: "Highlight reel" }} />
      <Stack.Screen name="join/[code]" options={{ title: "Join a team" }} />
      <Stack.Screen name="club/[id]" options={{ title: "" }} />
      <Stack.Screen name="athlete-edit/[id]" options={{ title: "Edit player card" }} />
      <Stack.Screen name="team-edit/[id]" options={{ title: "Edit team" }} />
      <Stack.Screen name="clip-edit/[id]" options={{ title: "Edit clip" }} />
    </Stack>
  );
}

function RootLayout() {
  const [fontsLoaded] = useFonts({
    BigShouldersDisplay_800ExtraBold, BigShouldersDisplay_900Black,
    Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold,
  });
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: colors.kit }} />;
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Gate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

// Reports crashes to Sentry once it is set up (see lib/sentry.ts).
export default Sentry.wrap(RootLayout);
