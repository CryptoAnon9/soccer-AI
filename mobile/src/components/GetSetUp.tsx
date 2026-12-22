import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { ChevronRight, X } from "lucide-react-native";
import { Muted, Panel, Press, s } from "@/components/ui";
import { colors, fonts } from "@/lib/constants";
import type { SetupStep } from "@/lib/setupSteps";

const KEY = "wz-setup-hidden";

/** Low-key "Ideas to try" at the bottom of the You tab. Only what they haven't done; nothing required. */
export default function GetSetUp({ userId, steps }: { userId: string; steps: SetupStep[] }) {
  const [hidden, setHidden] = useState(true); // until checked, so it doesn't flash
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => setHidden(v === userId), () => setHidden(false)); }, [userId]);
  const todo = steps.filter((x) => !x.done);
  if (hidden || todo.length === 0) return null;
  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.inkSoft }}>Ideas to try</Text>
        <Press hitSlop={10} onPress={() => { setHidden(true); AsyncStorage.setItem(KEY, userId).catch(() => {}); }} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <X size={14} color={colors.inkSoft} /><Text style={[s.semi, { fontSize: 14, color: colors.inkSoft }]}>Hide</Text>
        </Press>
      </View>
      <Panel>
        {todo.map((step, i) => (
          <Press key={step.key} onPress={() => router.push(step.href as Href)}
            style={[{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 }, i > 0 && s.row]}>
            <View style={{ flex: 1 }}>
              <Text style={[s.semi, { fontSize: 16 }]}>{step.title}</Text>
              <Muted style={{ fontSize: 14 }}>{step.text}</Muted>
            </View>
            <ChevronRight size={18} color={colors.inkSoft} />
          </Press>
        ))}
      </Panel>
    </View>
  );
}
