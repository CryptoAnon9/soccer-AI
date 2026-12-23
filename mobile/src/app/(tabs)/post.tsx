import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Text, View } from "react-native";
import { Globe, Image as ImageIcon, Lock, Send, Trophy, Users, Video } from "lucide-react-native";
import { Button, Choice, Field, Muted, Screen, Title, s, Press } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { athleteName, colors } from "@/lib/constants";
import { supabase } from "@/lib/supabase";
import ClipEditor, { MAX_CLIP_SECONDS } from "@/components/ClipEditor";
import { NO_EDITS, type ClipEdits } from "@/lib/edits";
import { MAX_MB, uploadClip } from "@/lib/upload";

type Picked = { uri: string; mimeType?: string | null; durationMs: number };

export default function Post() {
  const { session, profile } = useAuth();
  const [athletes, setAthletes] = useState<{ id: string; first_name: string; last_initial: string }[] | null>(null);
  const [teams, setTeams] = useState<{ id: string; club_name: string; team_name: string }[] | null>(null);
  // Coaches: post for the whole team, or send a clip to one player's family to approve.
  const params = useLocalSearchParams<{ team?: string; to?: string }>();
  const [teamId, setTeamId] = useState("");
  const [mode, setMode] = useState<"team" | "player">("team");
  const [sendTo, setSendTo] = useState("");
  const [roster, setRoster] = useState<{ team_id: string; id: string; name: string }[]>([]);
  const [athleteId, setAthleteId] = useState("");
  const [video, setVideo] = useState<Picked | null>(null);
  const [caption, setCaption] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [edits, setEdits] = useState<ClipEdits>(NO_EDITS);
  const [challenge, setChallenge] = useState<{ id: string; title: string } | null>(null);
  const [inChallenge, setInChallenge] = useState(false);

  useFocusEffect(useCallback(() => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
    supabase.from("challenges").select("id, title").lte("starts_on", today).gte("ends_on", today).order("starts_on", { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => setChallenge(data ?? null));
    if (!session) return;
    if (profile?.role === "coach") {
      supabase.from("teams").select("id, club_name, team_name").eq("coach_id", session.user.id).order("created_at").then(async ({ data }) => {
        const list = data ?? [];
        setTeams(list);
        if (!list.length) return;
        const wanted = list.find((t) => t.id === params.team)?.id;
        setTeamId((cur) => wanted ?? (cur || list[0].id));
        if (params.to) { setMode("player"); setSendTo(params.to); }
        const { data: rows } = await supabase.from("team_players").select("team_id, athlete:athletes(id, first_name, last_initial)").in("team_id", list.map((t) => t.id));
        setRoster((rows ?? []).filter((r: any) => r.athlete).map((r: any) => ({ team_id: r.team_id as string, id: r.athlete.id as string, name: athleteName(r.athlete) })).sort((x, y) => x.name.localeCompare(y.name)));
      });
      return;
    }
    supabase.from("athletes").select("id, first_name, last_initial").eq("owner_id", session.user.id).then(({ data }) => {
      setAthletes(data ?? []);
      if (data?.length) setAthleteId((cur) => cur || data[0].id);
    });
  }, [session, profile, params.team, params.to]));

  if (!session) {
    return (
      <Screen>
        <Title>Post a highlight</Title>
        <Muted>Sign in to share clips and find teams.</Muted>
        <Button title="Sign in" onPress={() => router.push("/sign-in")} />
      </Screen>
    );
  }

  const coach = profile?.role === "coach";
  if (coach && teams && teams.length === 0) {
    return (
      <Screen>
        <Title>Post a clip</Title>
        <Muted>Add your team first. Then you can post team clips and send clips to your players&apos; families.</Muted>
        <Button title="Add a team" onPress={() => router.push("/team/new")} />
      </Screen>
    );
  }

  if (!coach && athletes && athletes.length === 0) {
    return (
      <Screen>
        <Title>Post a highlight</Title>
        <Muted>First, set up a player card.</Muted>
        <Button title="Create player card" onPress={() => router.push("/athlete/new")} />
      </Screen>
    );
  }

  async function pick(fromCamera: boolean) {
    const perm = fromCamera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert("Permission needed", `Allow ${fromCamera ? "camera" : "photo library"} access in Settings to post a clip.`);
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: "videos", videoMaxDuration: fromCamera ? MAX_CLIP_SECONDS : 0, quality: 1 };
    const res = fromCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    if (a.fileSize && a.fileSize > MAX_MB * 1024 * 1024) return Alert.alert("Too big", `Clips must be under ${MAX_MB} MB. Try a shorter clip.`);
    const durationMs = a.duration ?? 0;
    setVideo({ uri: a.uri, mimeType: a.mimeType, durationMs });
    setEdits({ ...NO_EDITS, trimEnd: durationMs > MAX_CLIP_SECONDS * 1000 ? MAX_CLIP_SECONDS : null });
  }

  async function submit() {
    if (!video || !session) return;
    if (coach && mode === "player" && !sendTo) return Alert.alert("Pick a player", "Choose who this clip is for.");
    const len = (edits.trimEnd ?? video.durationMs / 1000) - (edits.trimStart ?? 0);
    if (len > MAX_CLIP_SECONDS + 0.05) return Alert.alert("Too long", `Trim your clip to ${MAX_CLIP_SECONDS} seconds or less in the Trim tab.`);
    const res = await uploadClip({
      edits,
      challengeId: inChallenge && challenge ? challenge.id : null,
      userId: session.user.id, athleteId: coach ? "" : athleteId, uri: video.uri, mimeType: video.mimeType, durationMs: video.durationMs, caption: caption.trim(), isPrivate, onStatus: setStatus,
      teamId: coach ? teamId : null, sendTo: coach && mode === "player" ? sendTo : null,
    });
    setStatus(null);
    if (res.error) return Alert.alert("Couldn't post", res.error);
    setVideo(null);
    setCaption("");
    setEdits(NO_EDITS);
    if (coach) {
      const sent = mode === "player";
      setSendTo("");
      Alert.alert(sent ? "Sent" : "Posted", sent ? "The family gets a notification. The clip goes on their player's card once they approve it." : "Your team clip is up.");
      router.push(`/team/${teamId}`);
    } else router.push(`/athlete/${athleteId}`);
  }

  return (
    <Screen>
      <Title>{coach ? "Post a clip" : "Post a highlight"}</Title>
      {coach && teams && (
        <View style={{ gap: 12 }}>
          {teams.length > 1 && (
            <Choice label="Team" value={teamId} onChange={(v) => { setTeamId(v); setSendTo(""); }} options={teams.map((t) => ({ value: t.id, label: `${t.club_name} ${t.team_name}` }))} />
          )}
          <View style={{ gap: 8 }}>
            <Text style={s.label}>Where it goes</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {([
                { v: "team", Icon: Users, title: "Team clip", text: "Posted for the whole team" },
                { v: "player", Icon: Send, title: "Send to a player", text: "The family approves it first" },
              ] as const).map(({ v, Icon, title, text }) => {
                const on = mode === v;
                return (
                  <Press key={v} onPress={() => setMode(v)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    style={{ flex: 1, gap: 4, padding: 14, borderRadius: 16, borderWidth: 2, borderColor: on ? colors.kit : colors.line, backgroundColor: on ? colors.kitWash : colors.paper }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Icon size={16} color={colors.ink} />
                      <Text style={[s.bold, { fontSize: 15 }]}>{title}</Text>
                    </View>
                    <Muted style={{ fontSize: 13, lineHeight: 17 }}>{text}</Muted>
                  </Press>
                );
              })}
            </View>
          </View>
          {mode === "player" && (roster.some((r) => r.team_id === teamId) ? (
            <Choice label="Player" value={sendTo} onChange={setSendTo} options={roster.filter((r) => r.team_id === teamId).map((r) => ({ value: r.id, label: r.name }))} />
          ) : (
            <Muted>No players on this team yet. Share your invite link from the team page; once families join you can send them clips.</Muted>
          ))}
        </View>
      )}
      {!coach && athletes && athletes.length > 1 && (
        <Choice label="Player" value={athleteId} onChange={setAthleteId} options={athletes.map((a) => ({ value: a.id, label: athleteName(a) }))} />
      )}
      {video ? (
        <>
          <ClipEditor uri={video.uri} durationMs={video.durationMs} edits={edits} onChange={setEdits} />
          <Button title="Choose a different clip" variant="ghost" onPress={() => { setVideo(null); setEdits(NO_EDITS); }} />
        </>
      ) : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button title="Record" icon={Video} onPress={() => pick(true)} style={{ flex: 1 }} />
          <Button title="From library" icon={ImageIcon} variant="ghost" onPress={() => pick(false)} style={{ flex: 1 }} />
        </View>
      )}
      <Muted style={{ fontSize: 14 }}>Up to {MAX_CLIP_SECONDS} seconds after trimming. Avoid showing school names, home addresses or other kids up close.</Muted>
      <Field label="Caption" value={caption} onChangeText={setCaption} maxLength={500} multiline placeholder="Weak-foot finish against Massapequa" />
      {!coach && challenge && (
        <Press onPress={() => setInChallenge(!inChallenge)} accessibilityRole="checkbox" accessibilityState={{ checked: inChallenge }}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 16, backgroundColor: inChallenge ? colors.ink : colors.yellowWash }}>
          <Trophy size={20} color={inChallenge ? "#fff" : colors.ink} />
          <Text style={[s.body, { flex: 1, fontSize: 15 }, inChallenge && { color: "#fff" }]}>{inChallenge ? "Entered in " : "Enter this week's challenge: "}<Text style={s.bold}>{challenge.title}</Text></Text>
        </Press>
      )}
      {!(coach && mode === "player") && <View style={{ gap: 8 }}>
        <Text style={s.label}>Who can see it</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[
            { v: false, Icon: Globe, title: "Public", text: "Anyone on Wazza" },
            { v: true, Icon: Lock, title: "Private", text: coach ? "You and your team's families" : "You and coaches you've contacted" },
          ].map(({ v, Icon, title, text }) => {
            const on = isPrivate === v;
            return (
              <Press key={title} onPress={() => setIsPrivate(v)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={{ flex: 1, gap: 4, padding: 14, borderRadius: 16, borderWidth: 2, borderColor: on ? colors.kit : colors.line, backgroundColor: on ? colors.kitWash : colors.paper }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Icon size={16} color={colors.ink} />
                  <Text style={[s.bold, { fontSize: 15 }]}>{title}</Text>
                </View>
                <Muted style={{ fontSize: 13, lineHeight: 17 }}>{text}</Muted>
              </Press>
            );
          })}
        </View>
      </View>}
      {coach && mode === "team" && !profile?.coach_verified && !isPrivate ? <Muted style={{ fontSize: 13 }}>Your coach account isn&apos;t verified yet, so team clips stay private to your team&apos;s families until it is.</Muted> : null}
      <Button title={coach && mode === "player" ? "Send to family" : "Post clip"} onPress={submit} loading={!!status} disabled={!video || (coach ? !teamId || (mode === "player" && !sendTo) : !athleteId)} />
      {status ? <Muted style={{ textAlign: "center" }}>{status}</Muted> : null}
      <Muted style={{ fontSize: 13, textAlign: "center" }}>Every clip gets an automatic safety check before it goes live.</Muted>
    </Screen>
  );
}
