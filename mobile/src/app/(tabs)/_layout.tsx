import { Tabs } from "expo-router";
import { Clapperboard, Plus, Search, Sparkles, UserRound, type LucideIcon } from "lucide-react-native";
import { View, type ColorValue } from "react-native";
import { useAuth } from "@/lib/auth";
import { colors, fonts } from "@/lib/constants";

function TabIcon({ Icon, focused, color, center }: { Icon: LucideIcon; focused: boolean; color: string; center?: boolean }) {
  if (center) {
    return (
      <View style={{ width: 44, height: 30, borderRadius: 10, backgroundColor: colors.kit, alignItems: "center", justifyContent: "center" }}>
        <Icon size={20} color="#fff" strokeWidth={2.6} />
      </View>
    );
  }
  return <Icon size={24} color={color} strokeWidth={focused ? 2.4 : 1.9} />;
}

const icon = (Icon: LucideIcon, center = false) => {
  const Comp = ({ focused, color }: { focused: boolean; color: ColorValue }) => <TabIcon Icon={Icon} focused={focused} color={String(color)} center={center} />;
  Comp.displayName = `TabIcon`;
  return Comp;
};

export default function TabsLayout() {
  const { profile } = useAuth();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.kit,
        tabBarInactiveTintColor: colors.inkSoft,
        tabBarLabelStyle: { fontFamily: fonts.semi, fontSize: 11 },
        tabBarStyle: { backgroundColor: colors.paper, borderTopColor: colors.line },
      }}
    >
      {/* The clip feed is the one dark screen; the tab bar goes dark with it. */}
      <Tabs.Screen
        name="index"
        options={{
          title: "Highlights",
          tabBarIcon: icon(Clapperboard),
          tabBarActiveTintColor: "#fff",
          tabBarInactiveTintColor: "rgba(255,255,255,0.55)",
          tabBarStyle: { backgroundColor: "#05070d", borderTopColor: "#05070d" },
        }}
      />
      <Tabs.Screen name="teams" options={{ title: "Teams", tabBarIcon: icon(Search) }} />
      <Tabs.Screen name="post" options={{ title: profile?.role === "coach" ? "Team" : "Post", tabBarIcon: icon(Plus, true) }} />
      <Tabs.Screen name="match" options={{ title: "AI Match", tabBarIcon: icon(Sparkles) }} />
      <Tabs.Screen name="me" options={{ title: "You", tabBarIcon: icon(UserRound) }} />
    </Tabs>
  );
}
