import { Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Button, Choice, Field, Heading, Muted, Panel, s } from "@/components/ui";
import { colors, fonts, LEVELS, shortLevel } from "@/lib/constants";
import { friendlyError, supabase } from "@/lib/supabase";

export type Season = { id: string; season: string; team_name: string; club: string | null; level: string | null; honors: string | null };

/** Player résumé: past seasons, teams and honors. Owner can add and remove. */
export default function CareerSection({ athleteId, seasons, isOwner, onChange }: { athleteId: string; seasons: Season[]; isOwner: boolean; onChange: () => void }) {
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ season: "", team_name: "", club: "", honors: "" });
  const [level, setLevel] = useState<string>("");
  const [busy, setBusy] = useState(false);

  async function add() {
    setBusy(true);
    const { error } = await supabase.from("athlete_history").insert({
      athlete_id: athleteId, season: f.season.trim(), team_name: f.team_name.trim(),
      club: f.club.trim() || null, honors: f.honors.trim() || null, level: level || null,
    });
    setBusy(false);
    if (error) return Alert.alert("Couldn't add that season", friendlyError(error, "Check the details and try again."));
    setF({ season: "", team_name: "", club: "", honors: "" });
    setLevel("");
    setAdding(false);
    onChange();
  }

  return (
    <View style={{ gap: 10, marginTop: 8 }}>
      <Heading>Career</Heading>
      {seasons.length === 0 ? (
        <Muted>{isOwner ? "Add past teams and honors. Coaches and recruiters look for this." : "No seasons added yet."}</Muted>
      ) : (
        <Panel>
          {seasons.map((h, i) => (
            <View key={h.id} style={[{ flexDirection: "row", gap: 12, padding: 14 }, i > 0 && s.row]}>
              <Text style={{ fontFamily: fonts.displayBlack, fontSize: 17, width: 74, color: colors.ink }}>{h.season}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[s.bold, { fontSize: 15 }]}>{h.club ? `${h.club} ` : ""}{h.team_name}</Text>
                <Muted style={{ fontSize: 13 }}>{[h.level ? shortLevel(h.level) : null, h.honors].filter(Boolean).join(" · ")}</Muted>
              </View>
              {isOwner && (
                <Pressable hitSlop={10} accessibilityLabel="Remove season" onPress={async () => { await supabase.from("athlete_history").delete().eq("id", h.id); onChange(); }}>
                  <Trash2 size={18} color={colors.inkSoft} />
                </Pressable>
              )}
            </View>
          ))}
        </Panel>
      )}
      {isOwner && !adding && <Button title="Add a season" variant="ghost" onPress={() => setAdding(true)} />}
      {isOwner && adding && (
        <Panel style={{ padding: 14, gap: 12 }}>
          <Field label="Season" value={f.season} onChangeText={(t) => setF({ ...f, season: t })} placeholder="2025-26" />
          <Field label="Team" value={f.team_name} onChangeText={(t) => setF({ ...f, team_name: t })} placeholder="2014 Girls Blue" />
          <Field label="Club" value={f.club} onChangeText={(t) => setF({ ...f, club: t })} placeholder="South Huntington SC" />
          <Choice label="Level" value={level} onChange={setLevel} options={[{ value: "", label: "Skip" }, ...LEVELS.map((l) => ({ value: l, label: shortLevel(l) }))]} />
          <Field label="Honors (optional)" value={f.honors} onChangeText={(t) => setF({ ...f, honors: t })} maxLength={200} placeholder="League champions, captain" />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="Cancel" variant="ghost" onPress={() => setAdding(false)} style={{ flex: 1 }} />
            <Button title="Add season" onPress={add} loading={busy} disabled={!f.season.trim() || !f.team_name.trim()} style={{ flex: 1 }} />
          </View>
        </Panel>
      )}
    </View>
  );
}
