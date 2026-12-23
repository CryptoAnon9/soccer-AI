import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Share, Text, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { Megaphone, MessageCircle, RefreshCw, Send, Share2, Trash2 } from "lucide-react-native";
import { create as createQr } from "qrcode/lib/core/qrcode";
import { Button, Card, Field, Heading, Muted, Press, s } from "@/components/ui";
import { ageGroup, athleteName, colors, fonts } from "@/lib/constants";
import { friendlyError, supabase } from "@/lib/supabase";

export type RosterRow = { athlete_id: string; first_name: string; last_initial: string; birth_year: number; positions: string[]; mine: boolean; contact_id: string | null };
export type TeamUpdate = { id: string; body: string; created_at: string };

const ago = (iso: string) => {
  const sec = (Date.now() - new Date(iso).getTime()) / 1000;
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))}m ago`;
  if (sec < 86400) return `${Math.round(sec / 3600)}h ago`;
  if (sec < 604800) return `${Math.round(sec / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

/** A QR code drawn with react-native-svg (no extra native code). */
function QrCode({ value, size }: { value: string; size: number }) {
  const { d, n } = useMemo(() => {
    const m = createQr(value, { errorCorrectionLevel: "M" }).modules;
    let path = "";
    for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.get(r, c)) path += `M${c + 1} ${r + 1}h1v1h-1z`;
    return { d: path, n: m.size + 2 };
  }, [value]);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} accessibilityLabel="QR code for the invite link">
      <Rect width={n} height={n} fill="#fff" />
      <Path d={d} fill={colors.ink} />
    </Svg>
  );
}

/** Coach only: the invite link, its code and QR code. */
export function InviteCard({ teamId, teamName, url, code, onReset }: { teamId: string; teamName: string; url: string; code: string; onReset: () => void }) {
  const [busy, setBusy] = useState(false);
  function reset() {
    Alert.alert("Make a new link?", "The old link, code and QR code stop working. Families already on the team stay on it.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Make new link",
        onPress: async () => {
          setBusy(true);
          const { error } = await supabase.rpc("reset_team_invite", { t: teamId });
          setBusy(false);
          if (error) Alert.alert("Couldn't reset the link", friendlyError(error));
          else onReset();
        },
      },
    ]);
  }
  return (
    <Card>
      <Heading>Invite families</Heading>
      <Muted>Send the link in your team group chat or show the QR code at practice. Families tap it, add their player, and they&apos;re on your roster.</Muted>
      <View style={{ alignItems: "center", paddingVertical: 6 }}>
        <View style={{ padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: "#fff" }}>
          <QrCode value={url} size={180} />
        </View>
        <Muted style={{ marginTop: 8 }}>Or join code <Text style={{ fontFamily: fonts.bold, color: colors.ink, letterSpacing: 1.5 }}>{code}</Text> in the app</Muted>
      </View>
      {/* The share sheet also has Copy. */}
      <Button title="Share link" icon={Share2} onPress={() => Share.share({ message: `Join ${teamName} on Wazza: ${url}` })} />
      <Press onPress={reset} disabled={busy} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 4 }}>
        <RefreshCw size={15} color={colors.kit} />
        <Text style={[s.semi, { color: colors.kit }]}>{busy ? "Making a new link…" : "Link passed around too far? Make a new one"}</Text>
      </Press>
    </Card>
  );
}

/** Team updates: the coach posts, families read. */
export function TeamUpdates({ teamId, isCoach, coachName, updates, families, onChange }: {
  teamId: string; isCoach: boolean; coachName: string; updates: TeamUpdate[]; families: number; onChange: () => void;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  async function post() {
    const text = body.trim();
    if (!text) return;
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("team_posts").insert({ team_id: teamId, author_id: u.user?.id, body: text.slice(0, 1000) });
    setBusy(false);
    if (error) return Alert.alert("Couldn't post the update", friendlyError(error));
    setBody("");
    onChange();
  }
  function remove(id: string) {
    Alert.alert("Delete this update?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => { await supabase.from("team_posts").delete().eq("id", id); onChange(); } },
    ]);
  }
  return (
    <View style={{ gap: 10 }}>
      <Heading style={{ marginTop: 8 }}>Team updates</Heading>
      {isCoach && (
        <Card>
          <Field value={body} onChangeText={setBody} placeholder="Practice moved to 6pm Thursday, field 2" multiline maxLength={1000} />
          <Button title="Post update" onPress={post} loading={busy} disabled={!body.trim()} />
          <Muted>{families === 0 ? "No families on the team yet." : `Goes to ${families} ${families === 1 ? "family" : "families"}.`}</Muted>
        </Card>
      )}
      {updates.length === 0 ? (
        <Muted>{isCoach ? "Updates you post go to every family on the team." : "No updates from the coach yet."}</Muted>
      ) : (
        updates.map((u) => (
          <Card key={u.id} style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" }}>
              <Megaphone size={16} color="#fff" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Muted style={{ fontSize: 13 }}>Coach {coachName} · {ago(u.created_at)}</Muted>
              <Text style={s.body}>{u.body}</Text>
            </View>
            {isCoach && (
              <Press onPress={() => remove(u.id)} hitSlop={10} accessibilityLabel="Delete update"><Trash2 size={17} color={colors.inkSoft} /></Press>
            )}
          </Card>
        ))
      )}
    </View>
  );
}

/** The roster: only the coach and families on the team can see it. */
export function Roster({ teamId, isCoach, roster, onChange }: { teamId: string; isCoach: boolean; roster: RosterRow[]; onChange: () => void }) {
  function takeOff(r: RosterRow) {
    const name = athleteName(r);
    Alert.alert(
      isCoach ? `Remove ${name}?` : `Take ${name} off this team?`,
      isCoach ? "Their family can rejoin only with the current invite link." : "You can rejoin with the coach's link.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: isCoach ? "Remove" : "Leave team",
          style: "destructive",
          onPress: async () => {
            const { error } = await supabase.from("team_players").delete().eq("team_id", teamId).eq("athlete_id", r.athlete_id);
            if (error) Alert.alert("Couldn't update the roster", friendlyError(error));
            onChange();
          },
        },
      ],
    );
  }
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 8 }}>
        <Heading>Roster</Heading>
        <Muted style={{ fontSize: 13 }}>{roster.length} {roster.length === 1 ? "player" : "players"} · only the team sees this</Muted>
      </View>
      {roster.length === 0 ? (
        <Muted>No one yet. Share the invite link with your families.</Muted>
      ) : (
        <Card style={{ padding: 0, gap: 0 }}>
          {roster.map((r, i) => (
            <View key={r.athlete_id} style={[{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 }, i > 0 && s.row]}>
              <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: colors.field, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontFamily: fonts.displayBlack, fontSize: 16, color: colors.ink }}>{ageGroup(r.birth_year)}</Text>
              </View>
              <Press onPress={() => router.push(`/athlete/${r.athlete_id}`)} style={{ flex: 1 }}>
                <Text style={[s.bold, { fontSize: 16 }]} numberOfLines={1}>{athleteName(r)}{r.mine ? <Text style={[s.semi, { color: colors.inkSoft }]}> (yours)</Text> : null}</Text>
                {r.positions?.length ? <Muted style={{ fontSize: 13 }}>{r.positions.join(" / ")}</Muted> : null}
              </Press>
              {isCoach && (
                <Press onPress={() => router.push({ pathname: "/post", params: { team: teamId, to: r.athlete_id } })} hitSlop={8} accessibilityLabel={`Send ${athleteName(r)} a clip`}>
                  <Send size={19} color={colors.kit} />
                </Press>
              )}
              {isCoach && (r.contact_id ? (
                <Press onPress={() => router.push(`/messages/new?to=${r.contact_id}&athlete=${r.athlete_id}`)} hitSlop={8} accessibilityLabel={`Message ${athleteName(r)}'s parent`}>
                  <MessageCircle size={20} color={colors.kit} />
                </Press>
              ) : <Muted style={{ fontSize: 11 }}>No parent{"\n"}linked</Muted>)}
              {(isCoach || r.mine) && (
                <Press onPress={() => takeOff(r)} hitSlop={8}>
                  <Text style={[s.semi, { color: colors.inkSoft, fontSize: 14 }]}>{isCoach ? "Remove" : "Leave"}</Text>
                </Press>
              )}
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}
