import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "@/lib/constants";

export function Screen({ children, scroll = true, style }: { children: React.ReactNode; scroll?: boolean; style?: ViewStyle }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.chalk }} edges={["top"]}>
      {scroll ? (
        <ScrollView contentContainerStyle={[{ padding: 16, gap: 12, paddingBottom: 48 }, style]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Title({ children }: { children: React.ReactNode }) {
  return <Text style={s.title}>{children}</Text>;
}
export function Muted({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[s.muted, style]}>{children}</Text>;
}
export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({
  title, onPress, variant = "primary", disabled, loading, style,
}: { title: string; onPress: () => void; variant?: "primary" | "ghost" | "danger"; disabled?: boolean; loading?: boolean; style?: ViewStyle }) {
  const bg = variant === "primary" ? colors.pitch : variant === "danger" ? colors.danger : "transparent";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, variant === "ghost" && s.ghost, style]}
    >
      {loading ? <ActivityIndicator color={variant === "ghost" ? colors.ink : "#fff"} /> : (
        <Text style={[s.btnText, variant === "ghost" && { color: colors.ink }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label?: string }) {
  return (
    <View style={{ gap: 4 }}>
      {label && <Text style={s.label}>{label}</Text>}
      <TextInput placeholderTextColor={colors.muted} {...props} style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: "top" }, props.style]} />
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={[s.chip, selected && { backgroundColor: colors.pitch }]}>
      <Text style={[s.chipText, selected && { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{children}</View>;
}

export function Choice<T extends string | number>({ label, options, value, onChange }: {
  label?: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <View style={{ gap: 4 }}>
      {label && <Text style={s.label}>{label}</Text>}
      <ChipRow>
        {options.map((o) => <Chip key={String(o.value)} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />)}
      </ChipRow>
    </View>
  );
}

export const s = StyleSheet.create({
  title: { fontSize: 26, fontWeight: "900", color: colors.ink },
  muted: { fontSize: 14, color: colors.muted },
  card: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 8 },
  btn: { borderRadius: 999, paddingVertical: 12, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  ghost: { borderWidth: 1, borderColor: "#d4d4d4" },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  label: { fontSize: 14, fontWeight: "600", color: "#404040" },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#d4d4d4", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: colors.ink },
  chip: { backgroundColor: "#f0f0f0", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 13, fontWeight: "600", color: "#404040" },
  bold: { fontWeight: "700", color: colors.ink },
  body: { fontSize: 15, color: colors.ink },
});
