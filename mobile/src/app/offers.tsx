import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Text, View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { Check, Globe, Inbox, Lock, X } from "lucide-react-native";
import { Button, Muted, Panel, Press, Screen, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { athleteName, colors } from "@/lib/constants";
import { fastPathFor, signMany } from "@/lib/clips";
import { supabase } from "@/lib/supabase";

type Offer = { id: string; player: string; coach: string; team: string; caption: string | null; url: string | null };

function Player({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => { p.loop = true; });
  return <VideoView player={player} style={{ width: "100%", aspectRatio: 9 / 16, backgroundColor: "#000" }} nativeControls contentFit="contain" />;
}

/** One clip a coach sent: watch it, then add it to the player's card (public or private) or decline. */
function OfferCard({ offer, onDone }: { offer: Offer; onDone: () => void }) {
  const [vis, setVis] = useState<"public" | "private">("public");
  const coach = /^coach\b/i.test(offer.coach) ? offer.coach : `Coach ${offer.coach}`;
  const [busy, setBusy] = useState(false);
  async function answer(accept: boolean) {
    setBusy(true);
    const { data, error } = await supabase.rpc("respond_clip_offer", { offer: offer.id, accept, vis });
    setBusy(false);
    if (error) return Alert.alert("Couldn't answer", error.code === "P0001" ? error.message : "Try again in a moment.");
    onDone();
    if (accept && data) router.push(`/clip/${data as string}`);
  }
  return (
    <Panel style={{ overflow: "hidden" }}>
      <View style={{ padding: 16, gap: 2 }}>
        <Text style={[s.bold, { fontSize: 16 }]}>{coach} sent a clip of {offer.player}</Text>
        <Muted style={{ fontSize: 14 }}>{offer.team}</Muted>
        {offer.caption ? <Text style={[s.body, { marginTop: 6 }]}>&ldquo;{offer.caption}&rdquo;</Text> : null}
      </View>
      {offer.url ? <Player url={offer.url} /> : <Muted style={{ padding: 16 }}>This video couldn&apos;t load.</Muted>}
      <View style={{ padding: 16, gap: 10 }}>
        <Text style={s.label}>If you add it</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {([
            { v: "public", Icon: Globe, title: "Public", text: "Anyone on Wazza" },
            { v: "private", Icon: Lock, title: "Private", text: "You and coaches you've contacted" },
          ] as const).map(({ v, Icon, title, text }) => {
            const on = vis === v;
            return (
              <Press key={v} onPress={() => setVis(v)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={{ flex: 1, gap: 4, padding: 12, borderRadius: 16, borderWidth: 2, borderColor: on ? colors.kit : colors.line, backgroundColor: on ? colors.kitWash : colors.paper }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon size={16} color={colors.ink} /><Text style={[s.bold, { fontSize: 15 }]}>{title}</Text></View>
                <Muted style={{ fontSize: 13, lineHeight: 17 }}>{text}</Muted>
              </Press>
            );
          })}
        </View>
        <Button title={`Add to ${offer.player}'s card`} icon={Check} onPress={() => answer(true)} loading={busy} />
        <Button title="Decline" icon={X} variant="ghost" onPress={() => answer(false)} disabled={busy} />
      </View>
    </Panel>
  );
}

/** Clips coaches sent to this family, waiting for a yes or no. */
export default function Offers() {
  const { session } = useAuth();
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const load = useCallback(async () => {
    if (!session) return;
    const { data } = await supabase
      .from("clip_offers")
      .select("id, caption, video_path, athlete:athletes(first_name, last_initial), team:teams(club_name, team_name), coach:profiles!clip_offers_coach_id_fkey(display_name)")
      .eq("status", "pending")
      .neq("coach_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(20);
    const rows = (data ?? []) as any[];
    const signed = await signMany(rows.flatMap((r) => [fastPathFor(r.video_path), r.video_path]));
    setOffers(rows.map((r) => ({
      id: r.id,
      player: r.athlete ? athleteName(r.athlete) : "your player",
      coach: r.coach?.display_name ?? "",
      team: r.team ? `${r.team.club_name} ${r.team.team_name}` : "",
      caption: r.caption,
      url: signed.get(fastPathFor(r.video_path)) ?? signed.get(r.video_path) ?? null,
    })));
  }, [session]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (offers === null) return <Screen><Muted>Loading…</Muted></Screen>;
  return (
    <Screen>
      <Muted>Your player&apos;s coach filmed these. Nothing is posted until you add it.</Muted>
      {offers.length === 0 ? (
        <View style={{ alignItems: "center", gap: 8, paddingVertical: 50 }}>
          <Inbox size={28} color={colors.inkSoft} />
          <Text style={s.heading}>You&apos;re all caught up</Text>
          <Muted style={{ textAlign: "center" }}>When a coach sends a clip of your player, it shows up here.</Muted>
        </View>
      ) : offers.map((o) => <OfferCard key={o.id} offer={o} onDone={() => setOffers((cur) => (cur ?? []).filter((x) => x.id !== o.id))} />)}
    </Screen>
  );
}
