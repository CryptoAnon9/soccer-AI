import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Share, View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { Share2 } from "lucide-react-native";
import { Button, Muted, Screen } from "@/components/ui";
import { WEB_URL } from "@/lib/constants";
import { apiGet } from "@/lib/supabase";

type Reel = { id: string; status: string; visibility: "public" | "private"; video_url: string | null; seconds: number | null };

function Player({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => { p.loop = false; });
  return <VideoView player={player} style={{ width: "100%", aspectRatio: 9 / 16, borderRadius: 18, backgroundColor: "#000" }} nativeControls contentFit="contain" />;
}

export default function WatchReel() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [reel, setReel] = useState<Reel | null | undefined>(undefined);
  useEffect(() => { apiGet<{ reel?: Reel }>(`/api/reels/${id}`).then((r) => setReel(r?.reel ?? null)); }, [id]);
  if (reel === undefined) return <Screen><Muted>Loading…</Muted></Screen>;
  if (!reel || !reel.video_url) return <Screen><Muted>This reel isn&apos;t available.</Muted></Screen>;
  return (
    <Screen>
      <View><Player url={reel.video_url} /></View>
      {reel.visibility === "public"
        ? <Button title="Share link" icon={Share2} onPress={() => Share.share({ message: `${WEB_URL}/reels/${reel.id}` })} />
        : <Muted>Only your family can watch this reel because it includes a private clip.</Muted>}
    </Screen>
  );
}
