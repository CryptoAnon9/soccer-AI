import { Text, View } from "react-native";
import { colors, fonts } from "@/lib/constants";

export default function Avatar({ name, coach, size = 48 }: { name: string; coach?: boolean; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: coach ? colors.ink : colors.line, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: coach ? "#fff" : colors.ink, fontFamily: fonts.bold, fontSize: size * 0.4 }}>{(name.trim()[0] ?? "?").toUpperCase()}</Text>
    </View>
  );
}
