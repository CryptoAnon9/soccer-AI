import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Image, Text, useWindowDimensions, View } from "react-native";
import { Film, Lock, Play, Trash2 } from "lucide-react-native";
import { Button, Field, Heading, Muted, Notice, Panel, Press, Screen, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fetchClips, type Clip } from "@/lib/clips";
import { colors, fonts } from "@/lib/constants";
import { api, apiGet, API_URL, supabase } from "@/lib/supabase";

type Reel = { id: string; status: "making" | "ready" | "failed"; visibility: "public" | "private"; error: string | null; seconds: number | null; poster_url: string | null; clips: number };

/** Pick 2-8 clips in order; the site makes the reel and sends a notification when it's ready. */
export default function MakeReel() {
  const { athleteId } = useLocalSearchParams<{ athleteId: string }>();
  const { session } = useAuth();
  const { width } = useWindowDimensions();
  const [clips, setClips] = useState<Clip[]>([]);
  const [reels, setReels] = useState<Reel[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [subtitle, setSubtitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const making = reels.some((r) => r.status === "making");

  const loadReels = useCallback(async () => {
    const r = await apiGet<{ reels?: Reel[]; error?: string }>(`/api/reels?athlete=${athleteId}`);
    setReels(r?.reels ?? []);
    if (r?.error) setNotice(r.error);
  }, [athleteId]);

  useFocusEffect(useCallback(() => {
    if (!session) return;
    fetchClips(session.user.id, { athleteId, limit: 60 }).then(setClips);
    loadReels();
  }, [session, athleteId, loadReels]));

  useEffect(() => {
    if (!making) return;
    const t = setInterval(loadReels, 4000);
    return () => clearInterval(t);
  }, [making, loadReels]);

  async function start() {
    setBusy(true);
    const res = await api<{ id?: string }>("/api/reels", { athleteId, postIds: picked, subtitle });
    setBusy(false);
    if (res.error) return Alert.alert("Couldn't start the reel", res.error);
    setPicked([]); setSubtitle("");
    loadReels();
  }

  function remove(id: string) {
    Alert.alert("Delete this reel?", "Your clips stay.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        const { data } = await supabase.auth.getSession();
        await fetch(`${API_URL}/api/reels/${id}`, { method: "DELETE", headers: { authorization: `Bearer ${data.session?.access_token ?? ""}` } });
        loadReels();
      } },
    ]);
  }

  const tile = (width - 32 - 16) / 3;
  const hasPrivate = picked.some((id) => clips.find((c) => c.id === id)?.visibility === "private");

  return (
    <Screen>
      <Muted>Wazza puts your best clips together behind a title card, ready to send to a coach.</Muted>
      {notice ? <Notice>{notice}</Notice> : null}
      {reels.length > 0 && (
        <View style={{ gap: 8 }}>
          <Heading>Your reels</Heading>
          <Panel>
            {reels.map((r, i) => (
              <View key={r.id} style={[{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }, i > 0 && s.row]}>
                <Press disabled={r.status !== "ready"} onPress={() => router.push(`/reel-watch/${r.id}`)} style={{ width: 54, height: 84, borderRadius: 8, overflow: "hidden", backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" }}>
                  {r.poster_url ? <Image source={{ uri: r.poster_url }} style={{ position: "absolute", width: "100%", height: "100%" }} /> : null}
                  {r.status === "ready" ? <Play size={18} color="#fff" fill="#fff" /> : <Film size={18} color="#fff" />}
                </Press>
                <View style={{ flex: 1 }}>
                  <Text style={[s.bold, { fontSize: 16 }]}>{r.status === "making" ? "Making your reel…" : r.status === "failed" ? "Couldn't make this reel" : `${r.clips} clips${r.seconds ? ` · ${Math.round(r.seconds)}s` : ""}`}</Text>
                  <Muted style={{ fontSize: 13 }}>{r.status === "making" ? "About a minute. You'll get a notification." : r.status === "failed" ? r.error ?? "Try again." : r.visibility === "public" ? "Tap to watch and share" : "Only your family can watch (has a private clip)"}</Muted>
                </View>
                <Press onPress={() => remove(r.id)} hitSlop={10} accessibilityLabel="Delete reel"><Trash2 size={18} color={colors.inkSoft} /></Press>
              </View>
            ))}
          </Panel>
        </View>
      )}
      <Heading>Pick your clips</Heading>
      <Muted>Tap 2 to 8 clips in the order they should play. Each clip&apos;s trim is used.</Muted>
      {clips.length < 2 ? <Notice>Post at least two clips to make a reel.</Notice> : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {clips.map((c) => {
            const n = picked.indexOf(c.id) + 1;
            return (
              <Press key={c.id} onPress={() => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : p.length >= 8 ? p : [...p, c.id]))}
                accessibilityState={{ selected: n > 0 }}
                style={{ width: tile, height: tile * (16 / 9), borderRadius: 10, overflow: "hidden", backgroundColor: colors.ink, borderWidth: n ? 3 : 0, borderColor: colors.ink }}>
                {c.poster_url ? <Image source={{ uri: c.poster_url }} style={{ width: "100%", height: "100%" }} /> : null}
                <View style={{ position: "absolute", top: 6, right: 6, width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: "#fff", backgroundColor: n ? "#fff" : "rgba(0,0,0,0.3)", alignItems: "center", justifyContent: "center" }}>
                  {n ? <Text style={{ fontFamily: fonts.bold, color: colors.ink }}>{n}</Text> : null}
                </View>
                {c.visibility === "private" ? <View style={{ position: "absolute", bottom: 6, left: 6 }}><Lock size={13} color="#fff" /></View> : null}
              </Press>
            );
          })}
        </View>
      )}
      <Field label="Line under the name (optional)" value={subtitle} onChangeText={setSubtitle} maxLength={80} placeholder="Left foot, vision, never stops running" />
      {hasPrivate ? <Muted>This reel includes a private clip, so only your family will be able to watch it.</Muted> : null}
      <Button title={making ? "Finishing your last reel first…" : picked.length < 2 ? "Pick at least 2 clips" : `Make reel with ${picked.length} clips`} onPress={start} loading={busy} disabled={picked.length < 2 || making} />
    </Screen>
  );
}
