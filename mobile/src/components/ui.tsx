import { useScrollToTop } from "expo-router";
import { useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type PressableProps, type ScrollViewInstance, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, fonts } from "@/lib/constants";

export function Screen({ children, scroll = true, style, edges = ["top"] }: {
  children: React.ReactNode; scroll?: boolean; style?: ViewStyle; edges?: ("top" | "bottom")[];
}) {
  // Tapping the tab you're already on scrolls back to the top (like every big app).
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroller);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.field }} edges={edges}>
      {scroll ? (
        <ScrollView ref={scroller} contentContainerStyle={[{ padding: 20, gap: 14, paddingBottom: 56 }, style]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Title({ children, style }: { children: React.ReactNode; style?: TextStyle }) {
  return <Text style={[s.title, style]}>{children}</Text>;
}
export function Heading({ children, style }: { children: React.ReactNode; style?: TextStyle }) {
  return <Text style={[s.heading, style]}>{children}</Text>;
}
export function Muted({ children, style, numberOfLines }: { children: React.ReactNode; style?: TextStyle; numberOfLines?: number }) {
  return <Text style={[s.muted, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Body({ children, style, numberOfLines }: { children: React.ReactNode; style?: TextStyle; numberOfLines?: number }) {
  return <Text style={[s.body, style]} numberOfLines={numberOfLines}>{children}</Text>;
}

/** One surface style. Rows inside use hairlines rather than more boxes. */
export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}
export function Panel({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.panel, style]}>{children}</View>;
}

export function Notice({ children, tone = "yellow" }: { children: React.ReactNode; tone?: "yellow" | "red" }) {
  return (
    <View style={[s.notice, tone === "red" && { backgroundColor: colors.redWash, borderLeftColor: colors.red }]}>
      <Text style={s.body}>{children}</Text>
    </View>
  );
}

export function Button({
  title, onPress, variant = "primary", disabled, loading, style, icon: Icon,
}: {
  title: string; onPress: () => void; variant?: "primary" | "ghost" | "danger"; disabled?: boolean; loading?: boolean; style?: ViewStyle; icon?: LucideIcon;
}) {
  const bg = variant === "primary" ? colors.kit : variant === "danger" ? colors.red : colors.paper;
  const fg = variant === "ghost" ? colors.ink : "#fff";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1, transform: [{ scale: pressed && !disabled ? 0.97 : 1 }] }, variant === "ghost" && s.ghost, style]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {Icon && <Icon size={18} color={fg} strokeWidth={2.2} />}
          <Text style={[s.btnText, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Field({ label, hint, secureTextEntry, ...props }: TextInputProps & { label?: string; hint?: string }) {
  // Password fields get a show/hide eye so people can check what they typed.
  const [show, setShow] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label && <Text style={s.label}>{label}</Text>}
      <View style={{ justifyContent: "center" }}>
        <TextInput
          placeholderTextColor="#8a8a8a"
          {...props}
          secureTextEntry={secureTextEntry && !show}
          autoCapitalize={secureTextEntry ? "none" : props.autoCapitalize}
          autoCorrect={secureTextEntry ? false : props.autoCorrect}
          style={[s.input, props.multiline && { minHeight: 96, textAlignVertical: "top", paddingTop: 12 }, secureTextEntry && { paddingRight: 48 }, props.style]}
        />
        {secureTextEntry ? (
          <Pressable onPress={() => setShow((v) => !v)} hitSlop={8} accessibilityRole="button" accessibilityLabel={show ? "Hide password" : "Show password"}
            style={{ position: "absolute", right: 6, width: 38, height: 38, alignItems: "center", justifyContent: "center" }}>
            {show ? <EyeOff size={19} color={colors.inkSoft} /> : <Eye size={19} color={colors.inkSoft} />}
          </Pressable>
        ) : null}
      </View>
      {hint && <Text style={s.hint}>{hint}</Text>}
    </View>
  );
}

export function Chip({ label, selected, onPress, tone }: { label: string; selected?: boolean; onPress?: () => void; tone?: "yellow" | "kit" }) {
  const bg = selected ? colors.kit : tone === "yellow" ? colors.yellow : tone === "kit" ? colors.kitWash : colors.paper;
  const fg = selected || tone === "yellow" ? "#fff" : tone === "kit" ? colors.kit : colors.ink;
  const bordered = !selected && !tone;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityState={onPress ? { selected: !!selected } : undefined}
      style={[s.chip, { backgroundColor: bg, borderColor: bordered ? colors.line : bg }]}
    >
      <Text style={[s.chipText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
}

export function Choice<T extends string | number>({ label, options, value, onChange }: {
  label?: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      {label && <Text style={s.label}>{label}</Text>}
      <ChipRow>
        {options.map((o) => <Chip key={String(o.value)} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />)}
      </ChipRow>
    </View>
  );
}

/** Position badge, like a shirt number. */
export function PositionBox({ p, size = "md" }: { p: string; size?: "sm" | "md" }) {
  const sm = size === "sm";
  return (
    <View style={{ borderWidth: 2, borderColor: colors.ink, borderRadius: 6, minWidth: sm ? 34 : 42, height: sm ? 26 : 32, paddingHorizontal: 5, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontFamily: fonts.displayBlack, fontSize: sm ? 15 : 18, color: colors.ink }}>{p}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 42, lineHeight: 42, color: colors.ink, letterSpacing: -0.3 },
  heading: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.inkSoft },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.ink },
  bold: { fontFamily: fonts.bold, color: colors.ink },
  semi: { fontFamily: fonts.semi, color: colors.ink },
  num: { fontFamily: fonts.displayBlack, color: colors.ink },
  card: { backgroundColor: colors.paper, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.line, padding: 16, gap: 10 },
  panel: { backgroundColor: colors.paper, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.line, overflow: "hidden" },
  row: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.line },
  btn: { borderRadius: 999, paddingVertical: 14, paddingHorizontal: 20, alignItems: "center", justifyContent: "center", minHeight: 50 },
  ghost: { borderWidth: 1.5, borderColor: colors.line },
  btnText: { fontFamily: fonts.bold, fontSize: 16 },
  label: { fontFamily: fonts.semi, fontSize: 15, color: colors.ink },
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.inkSoft },
  input: {
    backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.line, borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.ink, fontFamily: fonts.body,
  },
  chip: { borderRadius: 10, borderWidth: 1.5, paddingHorizontal: 13, paddingVertical: 8 },
  chipText: { fontFamily: fonts.semi, fontSize: 14 },
  notice: { backgroundColor: colors.yellowWash, borderLeftWidth: 4, borderLeftColor: colors.yellow, borderRadius: 12, padding: 14 },
});

/**
 * Pressable that dims the moment a finger lands on it, so every tap gets instant feedback.
 * Works with a plain style or a ({ pressed }) => style function.
 */
export function Press({ style, ...props }: PressableProps) {
  return (
    <Pressable
      {...props}
      style={(state) => [typeof style === "function" ? style(state) : style, state.pressed && !props.disabled && { opacity: 0.55 }]}
    />
  );
}
