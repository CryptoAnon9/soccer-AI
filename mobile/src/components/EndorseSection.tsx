import { Award, Bookmark, BookmarkCheck } from "lucide-react-native";
import { useState } from "react";
import { Text, View } from "react-native";
import { Button, Chip, ChipRow, Muted, Panel, s } from "@/components/ui";
import { colors, SKILLS } from "@/lib/constants";
import { supabase } from "@/lib/supabase";

/** Shows coach endorsements; verified coaches can endorse, any coach can shortlist. */
export default function EndorseSection(props: {
  athleteId: string; me: string | null; isCoach: boolean; isVerified: boolean; isOwner: boolean;
  bySkill: [string, string[]][]; mine: string[]; shortlisted: boolean; onChange: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState(new Set(props.mine));
  const [saved, setSaved] = useState(props.shortlisted);

  async function toggleSkill(k: string) {
    const on = mine.has(k);
    const next = new Set(mine);
    if (on) next.delete(k); else next.add(k);
    setMine(next);
    if (on) await supabase.from("endorsements").delete().eq("athlete_id", props.athleteId).eq("coach_id", props.me!).eq("skill", k);
    else await supabase.from("endorsements").insert({ athlete_id: props.athleteId, coach_id: props.me, skill: k });
  }
  async function toggleShortlist() {
    setSaved(!saved);
    if (saved) await supabase.from("shortlists").delete().eq("coach_id", props.me!).eq("athlete_id", props.athleteId);
    else await supabase.from("shortlists").upsert({ coach_id: props.me, athlete_id: props.athleteId });
  }

  return (
    <View style={{ gap: 10 }}>
      {props.bySkill.length > 0 && (
        <View style={{ gap: 6, alignItems: "center" }}>
          <Muted style={{ fontSize: 13 }}>Endorsed by coaches</Muted>
          <ChipRow>
            {props.bySkill.map(([k, names]) => <Chip key={k} tone="kit" label={`${SKILLS[k] ?? k}${names.length > 1 ? ` ×${names.length}` : ""}`} />)}
          </ChipRow>
        </View>
      )}
      {props.isCoach && !props.isOwner && (
        <>
          <Button title={saved ? "On your shortlist" : "Save to shortlist"} icon={saved ? BookmarkCheck : Bookmark} variant={saved ? "primary" : "ghost"} onPress={toggleShortlist} />
          {props.isVerified && !open && <Button title="Endorse skills" icon={Award} variant="ghost" onPress={() => setOpen(true)} />}
          {props.isVerified && open && (
            <Panel style={{ padding: 14, gap: 10 }}>
              <Text style={[s.semi, { fontSize: 15 }]}>Which skills can you vouch for? Families see your name next to each one.</Text>
              <ChipRow>{Object.entries(SKILLS).map(([k, label]) => <Chip key={k} label={label} selected={mine.has(k)} onPress={() => toggleSkill(k)} />)}</ChipRow>
              <Button title="Done" variant="ghost" onPress={() => { setOpen(false); props.onChange(); }} />
            </Panel>
          )}
          {!props.isVerified && <Muted style={{ fontSize: 13, textAlign: "center", color: colors.inkSoft }}>Get verified to endorse players.</Muted>}
        </>
      )}
    </View>
  );
}
