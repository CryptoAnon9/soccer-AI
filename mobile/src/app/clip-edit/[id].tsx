import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";
import { Button, Chip, ChipRow, Choice, Field, Muted, Screen, s } from "@/components/ui";
import { LABEL_PRESETS, LOOKS, sanitizeEdits, type LabelPos, type LookId } from "@/lib/edits";
import { friendlyError, supabase } from "@/lib/supabase";

export default function EditClip() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [ready, setReady] = useState(false);
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [look, setLook] = useState<LookId>("original");
  const [speed, setSpeed] = useState<number>(1);
  const [label, setLabel] = useState("");
  const [labelPos, setLabelPos] = useState<LabelPos>("bottom");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from("posts").select("caption, visibility, look, speed, label_text, label_pos").eq("id", id).maybeSingle().then(({ data: p }) => {
      if (!p) return;
      setCaption(p.caption ?? ""); setVisibility(p.visibility); setLook(p.look); setSpeed(p.speed); setLabel(p.label_text ?? ""); setLabelPos(p.label_pos); setReady(true);
    });
  }, [id]);

  async function save() {
    setBusy(true);
    const e = sanitizeEdits({ look, speed: speed as 1 | 0.5, labelText: label, labelPos });
    const { error } = await supabase.from("posts").update({
      caption: caption.trim().slice(0, 500) || null, visibility, look: e.look, speed: e.speed, label_text: e.labelText ?? null, label_pos: e.labelPos,
    }).eq("id", id);
    setBusy(false);
    if (error) return Alert.alert("Couldn't save", friendlyError(error, "Try again."));
    router.back();
  }

  if (!ready) return <Screen><Muted>Loading…</Muted></Screen>;
  return (
    <Screen edges={[]}>
      <Field label="Caption" value={caption} onChangeText={setCaption} multiline maxLength={500} />
      <Choice label="Look" value={look} onChange={setLook} options={LOOKS.map((l) => ({ value: l.id, label: l.name }))} />
      <Choice<number> label="Speed" value={speed} onChange={setSpeed} options={[{ value: 1, label: "Normal" }, { value: 0.5, label: "Slow-mo" }]} />
      <Field label="Label" value={label} onChangeText={setLabel} maxLength={40} placeholder="No label" />
      <ChipRow>{LABEL_PRESETS.map((t) => <Chip key={t} label={t} selected={label === t} onPress={() => setLabel(t)} />)}</ChipRow>
      <View style={{ gap: 8 }}>
        <Text style={s.label}>Label position</Text>
        <ChipRow>{(["top", "center", "bottom"] as LabelPos[]).map((p) => <Chip key={p} label={p === "center" ? "Middle" : p === "top" ? "Top" : "Bottom"} selected={labelPos === p} onPress={() => setLabelPos(p)} />)}</ChipRow>
      </View>
      <Choice label="Who can see it" value={visibility} onChange={setVisibility} options={[{ value: "public", label: "Public" }, { value: "private", label: "Private" }]} />
      <Button title="Save changes" onPress={save} loading={busy} />
    </Screen>
  );
}
