import { Tabs, useSegments } from "expo-router";
import { Clapperboard, Plus, Search, Sparkles, UserRound, type LucideIcon } from "lucide-react-native";
import { View, type ColorValue } from "react-native";
import { useAuth } from "@/lib/auth";
import SwipeTabBar from "@/components/SwipeTabBar";
import { colors } from "@/lib/constants";

function TabIcon({ Icon, focused, color, center, dark }: { Icon: LucideIcon; focused: boolean; color: string; center?: boolean; dark?: boolean }) {
  if (center) {
    return (
      <View style={{ width: 44, height: 30, borderRadius: 10, backgroundColor: dark ? "#fff" : colors.kit, alignItems: "center", justifyContent: "center" }}>
        <Icon size={20} color={dark ? colors.ink : "#fff"} strokeWidth={2.6} />
      </View>
    );
  }
  return (
    <View style={{ alignItems: "center", gap: 4 }}>
      <Icon size={26} color={color} strokeWidth={focused ? 2.4 : 1.9} />
      {/* with no labels, a small dot marks the current tab */}
      <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: focused ? color : "transparent" }} />
    </View>
  );
}

const icon = (Icon: LucideIcon, center = false, dark = false) => {
  const Comp = ({ focused, color }: { focused: boolean; color: ColorValue }) => <TabIcon Icon={Icon} focused={focused} color={String(color)} center={center} dark={dark} />;
  Comp.displayName = `TabIcon`;
  return Comp;
};

export default function TabsLayout() {
  const { profile } = useAuth();
  const segments = useSegments() as string[];
  // On the clip feed the tab bar is black, so the center button flips to white.
  const onFeed = segments[0] === "(tabs)" && (segments.length === 1 || segments[1] === "index");
  return (
    <Tabs
      tabBar={(props) => <SwipeTabBar {...props} />}
      screenOptions={{
        // Icons only. Each tab keeps its name for screen readers (from its title).
        tabBarShowLabel: false,
        headerShown: false,
        tabBarActiveTintColor: colors.kit,
        tabBarInactiveTintColor: colors.inkSoft,
        tabBarStyle: { backgroundColor: colors.paper, borderTopColor: colors.line },
      }}
    >
      {/* The clip feed is the one dark screen; the tab bar goes dark with it. */}
      <Tabs.Screen
        name="index"
        options={{
          title: "Clips",
          tabBarIcon: icon(Clapperboard),
          tabBarActiveTintColor: "#fff",
          tabBarInactiveTintColor: "rgba(255,255,255,0.55)",
          tabBarStyle: { backgroundColor: "#000000", borderTopColor: "#000000" },
        }}
      />
      <Tabs.Screen name="teams" options={{ title: "Teams", tabBarIcon: icon(Search) }} />
      <Tabs.Screen name="post" options={{ title: profile?.role === "coach" ? "Team" : "Post", tabBarIcon: icon(Plus, true, onFeed) }} />
      <Tabs.Screen name="match" options={{ title: "AI Match", tabBarIcon: icon(Sparkles) }} />
      <Tabs.Screen name="me" options={{ title: "You", tabBarIcon: icon(UserRound) }} />
    </Tabs>
  );
}
