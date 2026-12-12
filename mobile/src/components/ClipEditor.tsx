import Slider from "@react-native-community/slider";
import { VideoView } from "expo-video";
import { getThumbnailAsync } from "expo-video-thumbnails";
import { Gauge, Palette, Scissors, Type, type LucideIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import LookLayers from "@/components/LookLayers";
import { Chip, ChipRow, Field, Muted, Notice, s } from "@/components/ui";
import { colors, fonts } from "@/lib/constants";
import { fmtTime, LABEL_PRESETS, lookById, LOOKS, NO_EDITS, type ClipEdits, type LabelPos } from "@/lib/edits";
import { useEditedPlayer } from "@/lib/useEditedPlayer";

type Tab = "trim" | "look" | "speed" | "label";
const TABS: { id: Tab; label: string; Icon: LucideIcon }[] = [
  { id: "trim", label: "Trim", Icon: Scissors },
  { id: "look", label: "Look", Icon: Palette },
  { id: "speed", label: "Speed", Icon: Gauge },
  { id: "label", label: "Label", Icon: Type },
];
export const MAX_CLIP_SECONDS = 60;

/** Live preview + trim / look / speed / label controls. Edits are saved as instructions, not baked in. */
export default function ClipEditor({ uri, durationMs, edits, onChange }: { uri: string; durationMs: number; edits: ClipEdits; onChange: (e: ClipEdits) => void }) {
  const duration = Math.max(1, durationMs / 1000);
  const [tab, setTab] = useState<Tab>("trim");
  const [thumb, setThumb] = useState<string | null>(null);
  const player = useEditedPlayer(uri, edits, (p) => { p.muted = true; p.play(); });
  const look = lookById(edits.look);
  const start = edits.trimStart ?? 0;
  const end = edits.trimEnd ?? duration;
  const length = Math.max(0, end - start);
  const set = (patch: Partial<ClipEdits>) => onChange({ ...edits, ...patch });

  useEffect(() => {
    getThumbnailAsync(uri, { time: Math.min(1000, durationMs / 2), quality: 0.6 }).then((t) => setThumb(t.uri)).catch(() => setThumb(null));
  }, [uri, durationMs]);

  return (
    <View style={{ gap: 12 }}>
      <View style={{ height: 420, borderRadius: 20, overflow: "hidden", backgroundColor: "#000" }}>
        <VideoView
          player={player}
          style={[{ flex: 1 }, look.brightness !== 1 ? { filter: [{ brightness: look.brightness }] } : null]}
          contentFit="contain"
          nativeControls={false}
        />
        <LookLayers edits={edits} labelBottom={28} labelSize={30} />
        {edits.speed === 0.5 && (
          <View style={{ position: "absolute", left: 12, top: 12, backgroundColor: "rgba(13,27,46,0.7)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Text style={{ color: "#fff", fontFamily: fonts.bold, fontSize: 12 }}>Slow-mo</Text>
          </View>
        )}
      </View>

      <View style={{ backgroundColor: colors.paper, borderRadius: 18, borderWidth: 1, borderColor: colors.line, overflow: "hidden" }}>
        <View accessibilityRole="tablist" style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.line }}>
          {TABS.map(({ id, label, Icon }) => {
            const on = tab === id;
            return (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setTab(id)}
                style={{ flex: 1, alignItems: "center", gap: 3, paddingVertical: 10, backgroundColor: on ? colors.kitWash : colors.paper }}>
                <Icon size={20} color={on ? colors.kit : colors.inkSoft} />
                <Text style={{ fontFamily: fonts.semi, fontSize: 12, color: on ? colors.kit : colors.inkSoft }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ padding: 14, gap: 12 }}>
          {tab === "trim" && (
            <>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
                <Text style={[s.bold, { fontSize: 16 }]}>Clip length <Text style={{ fontFamily: fonts.displayBlack, fontSize: 20 }}>{fmtTime(length)}</Text></Text>
                <Muted style={{ fontSize: 13 }}>{fmtTime(start)} to {fmtTime(end)}</Muted>
              </View>
              <Text style={s.label}>Start</Text>
              <Slider minimumValue={0} maximumValue={Math.max(0, duration - 1)} step={0.1} value={start}
                minimumTrackTintColor={colors.kit} thumbTintColor={colors.kit}
                onSlidingComplete={(v) => set({ trimStart: v, trimEnd: Math.max(end, v + 1) })} />
              <Text style={s.label}>End</Text>
              <Slider minimumValue={1} maximumValue={duration} step={0.1} value={end}
                minimumTrackTintColor={colors.kit} thumbTintColor={colors.kit}
                onSlidingComplete={(v) => set({ trimEnd: v, trimStart: Math.min(start, v - 1) })} />
              {length > MAX_CLIP_SECONDS + 0.05 && <Notice>Trim it to {MAX_CLIP_SECONDS} seconds or less to post.</Notice>}
            </>
          )}

          {tab === "look" && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {LOOKS.map((l) => {
                const on = edits.look === l.id;
                return (
                  <Pressable key={l.id} onPress={() => set({ look: l.id })} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ alignItems: "center", gap: 6 }}>
                    <View style={{ width: 84, height: 112, borderRadius: 12, overflow: "hidden", backgroundColor: "#000", borderWidth: 3, borderColor: on ? colors.kit : "transparent" }}>
                      {thumb ? <Image source={{ uri: thumb }} style={[{ flex: 1 }, l.brightness !== 1 ? { filter: [{ brightness: l.brightness }] } : null]} /> : null}
                      <LookLayers edits={{ ...NO_EDITS, look: l.id }} />
                    </View>
                    <Text style={{ fontFamily: fonts.semi, fontSize: 12, color: on ? colors.kit : colors.ink }}>{l.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {tab === "speed" && (
            <View style={{ flexDirection: "row", gap: 8 }}>
              {([
                { v: 1, title: "Normal", text: "Real-time" },
                { v: 0.5, title: "Slow-mo", text: "Half speed, great for a finish or a save" },
              ] as const).map((o) => {
                const on = edits.speed === o.v;
                return (
                  <Pressable key={o.v} onPress={() => set({ speed: o.v })} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    style={{ flex: 1, padding: 14, gap: 4, borderRadius: 16, borderWidth: 2, borderColor: on ? colors.kit : colors.line, backgroundColor: on ? colors.kitWash : colors.paper }}>
                    <Text style={[s.bold, { fontSize: 16 }]}>{o.title}</Text>
                    <Muted style={{ fontSize: 13, lineHeight: 17 }}>{o.text}</Muted>
                  </Pressable>
                );
              })}
            </View>
          )}

          {tab === "label" && (
            <>
              <Field label="Text on the clip" value={edits.labelText ?? ""} onChangeText={(t) => set({ labelText: t })} maxLength={40} placeholder="Type your own" />
              <ChipRow>
                {LABEL_PRESETS.map((t) => <Chip key={t} label={t} selected={edits.labelText === t} onPress={() => set({ labelText: t })} />)}
                {edits.labelText ? <Chip label="No label" onPress={() => set({ labelText: null })} /> : null}
              </ChipRow>
              <Text style={s.label}>Position</Text>
              <ChipRow>
                {(["top", "center", "bottom"] as LabelPos[]).map((p) => (
                  <Chip key={p} label={p === "center" ? "Middle" : p === "top" ? "Top" : "Bottom"} selected={edits.labelPos === p} onPress={() => set({ labelPos: p })} />
                ))}
              </ChipRow>
            </>
          )}
        </View>
      </View>
    </View>
  );
}
