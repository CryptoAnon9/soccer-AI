import { Tabs } from "expo-router";
import { Text } from "react-native";
import { useAuth } from "@/lib/auth";
import { colors } from "@/lib/constants";

function TabIcon({ emoji, focused }: { emoji: string; focused: boolean }) {
  return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.6 }}>{emoji}</Text>;
}
const icon = (emoji: string) => {
  const Icon = ({ focused }: { focused: boolean }) => <TabIcon emoji={emoji} focused={focused} />;
  Icon.displayName = `TabIcon(${emoji})`;
  return Icon;
};

export default function TabsLayout() {
  const { profile } = useAuth();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.pitch }}>
      <Tabs.Screen name="index" options={{ title: "Feed", tabBarIcon: icon("🎬") }} />
      <Tabs.Screen name="teams" options={{ title: "Teams", tabBarIcon: icon("🔎") }} />
      <Tabs.Screen name="post" options={{ title: profile?.role === "coach" ? "Team" : "Post", tabBarIcon: icon("➕") }} />
      <Tabs.Screen name="match" options={{ title: "AI Match", tabBarIcon: icon("✨") }} />
      <Tabs.Screen name="me" options={{ title: "Me", tabBarIcon: icon("👤") }} />
    </Tabs>
  );
}
