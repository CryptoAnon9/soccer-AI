import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useState } from "react";
import { Alert, Pressable, Switch, Text, View } from "react-native";
import { Button, Card, Choice, Field, Muted, Screen, Title, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { athleteName, colors } from "@/lib/constants";
import { supabase } from "@/lib/supabase";
import { MAX_MB, MAX_SECONDS, uploadClip } from "@/lib/upload";

type Picked = { uri: string; mimeType?: string | null; durationMs: number };

function Preview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; p.muted = true; p.play(); });
  return <VideoView player={player} style={{ width: "100%", height: 320, borderRadius: 12, backgroundColor: "#000" }} contentFit="contain" />;
}

export default function Post() {
  const { session, profile } = useAuth();
  const [athletes, setAthletes] = useState<{ id: string; first_name: string; last_initial: string }[] | null>(null);
  const [teams, setTeams] = useState<{ id: string; club_name: string; team_name: string }[]>([]);
  const [athleteId, setAthleteId] = useState("");
  const [video, setVideo] = useState<Picked | null>(null);
  const [caption, setCaption] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (!session) return;
    if (profile?.role === "coach") {
      supabase.from("teams").select("id, club_name, team_name").eq("coach_id", session.user.id).then(({ data }) => setTeams(data ?? []));
      return;
    }
    supabase.from("athletes").select("id, first_name, last_initial").eq("owner_id", session.user.id).then(({ data }) => {
      setAthletes(data ?? []);
      if (data?.length) setAthleteId((cur) => cur || data[0].id);
    });
  }, [session, profile]));

  if (!session) {
    return (
      <Screen>
        <Title>Post a highlight</Title>
        <Muted>Sign in to share clips and find teams.</Muted>
        <Button title="Sign in" onPress={() => router.push("/sign-in")} />
      </Screen>
    );
  }

  if (profile?.role === "coach") {
    return (
      <Screen>
        <Title>Your teams</Title>
        {teams.map((t) => (
          <Pressable key={t.id} onPress={() => router.push(`/team/${t.id}`)}>
            <Card><Text style={s.bold}>{t.club_name} · {t.team_name}</Text><Muted>Post openings and reply to interested players</Muted></Card>
          </Pressable>
        ))}
        <Button title="+ Add a team" onPress={() => router.push("/team/new")} />
      </Screen>
    );
  }

  if (athletes && athletes.length === 0) {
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
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: "videos", videoMaxDuration: MAX_SECONDS, allowsEditing: true, quality: 1 };
    const res = fromCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    if (a.duration && a.duration > MAX_SECONDS * 1000 + 500) return Alert.alert("Too long", `Trim your clip to ${MAX_SECONDS} seconds or less.`);
    if (a.fileSize && a.fileSize > MAX_MB * 1024 * 1024) return Alert.alert("Too big", `Clips must be under ${MAX_MB} MB. Try a shorter clip.`);
    setVideo({ uri: a.uri, mimeType: a.mimeType, durationMs: a.duration ?? 0 });
  }

  async function submit() {
    if (!video || !session) return;
    const res = await uploadClip({
      userId: session.user.id, athleteId, uri: video.uri, mimeType: video.mimeType, durationMs: video.durationMs, caption: caption.trim(), isPrivate, onStatus: setStatus,
    });
    setStatus(null);
    if (res.error) return Alert.alert("Couldn't post", res.error);
    setVideo(null);
    setCaption("");
    router.push(`/athlete/${athleteId}`);
  }

  return (
    <Screen>
      <Title>Post a highlight</Title>
      {athletes && athletes.length > 1 && (
        <Choice label="Player" value={athleteId} onChange={setAthleteId} options={athletes.map((a) => ({ value: a.id, label: athleteName(a) }))} />
      )}
      {video ? (
        <>
          <Preview uri={video.uri} />
          <Button title="Choose a different clip" variant="ghost" onPress={() => setVideo(null)} />
        </>
      ) : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button title="🎥 Record" onPress={() => pick(true)} style={{ flex: 1 }} />
          <Button title="🖼️ Library" onPress={() => pick(false)} style={{ flex: 1 }} />
        </View>
      )}
      <Muted>Up to {MAX_SECONDS} seconds. Avoid showing school names, home addresses or other kids up close.</Muted>
      <Field label="Caption" value={caption} onChangeText={setCaption} maxLength={500} multiline placeholder="Weak-foot finish vs. Massapequa 🔥" />
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Switch value={isPrivate} onValueChange={setIsPrivate} trackColor={{ true: colors.pitch }} accessibilityLabel="Private clip" />
          <Text style={[s.body, { flex: 1 }]}>
            <Text style={s.bold}>Private</Text>: only you and coaches you&apos;ve sent interest to can see it. Off = public.
          </Text>
        </View>
      </Card>
      <Button title={status ?? "Post clip"} onPress={submit} loading={!!status} disabled={!video || !athleteId} />
      <Muted>Every clip gets an automatic safety check before it goes live.</Muted>
    </Screen>
  );
}
