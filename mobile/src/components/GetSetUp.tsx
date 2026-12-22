import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Check, ChevronRight, X } from "lucide-react-native";
import { Card, Muted, Press, s } from "@/components/ui";
import { colors, fonts } from "@/lib/constants";
import type { SetupStep } from "@/lib/setupSteps";

const KEY = "wz-setup-hidden";

/** "Get set up" checklist for new accounts. Ticks itself off; can be hidden. */
export default function GetSetUp({ userId, steps }: { userId: string; steps: SetupStep[] }) {
  const [hidden, setHidden] = useState(true); // until we've checked, so it doesn't flash
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => setHidden(v === userId), () => setHidden(false)); }, [userId]);
  const done = steps.filter((x) => x.done).length;
  if (hidden || done === steps.length) return null;
  const next = steps.find((x) => !x.done);
  return (
    <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", padding: 16, paddingBottom: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 24, color: colors.ink }}>Get set up</Text>
          <Muted style={{ fontSize: 14 }}>{done} of {steps.length} done</Muted>
        </View>
        <Press hitSlop={12} accessibilityLabel="Hide checklist" onPress={() => { setHidden(true); AsyncStorage.setItem(KEY, userId).catch(() => {}); }}>
          <X size={20} color={colors.inkSoft} />
        </Press>
      </View>
      <View style={{ marginHorizontal: 16, marginBottom: 6, height: 6, borderRadius: 3, backgroundColor: colors.field, overflow: "hidden" }}>
        <View style={{ width: `${(done / steps.length) * 100}%`, height: "100%", backgroundColor: colors.ink, borderRadius: 3 }} />
      </View>
      {steps.map((step) => step.done ? (
        <View key={step.key} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 11 }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" }}><Check size={14} color="#fff" strokeWidth={3} /></View>
          <Text style={[s.semi, { color: colors.inkSoft, textDecorationLine: "line-through" }]}>{step.title}</Text>
        </View>
      ) : (
        <Press key={step.key} onPress={() => router.push(step.href as Href)}
          style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: step === next ? colors.field : "transparent" }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.line }} />
          <View style={{ flex: 1 }}>
            <Text style={[s.bold, { fontSize: 16 }]}>{step.title}</Text>
            <Muted style={{ fontSize: 14 }}>{step.text}</Muted>
          </View>
          <ChevronRight size={18} color={colors.inkSoft} />
        </Press>
      ))}
    </Card>
  );
}
