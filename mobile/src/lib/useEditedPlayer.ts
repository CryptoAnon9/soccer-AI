import { useEffect } from "react";
import { useVideoPlayer, type VideoPlayer } from "expo-video";
import type { ClipEdits } from "./edits";

// expo-video players are controlled imperatively; keep the writes in plain helpers.
function setRate(p: VideoPlayer, rate: number) {
  p.playbackRate = rate;
}
function seek(p: VideoPlayer, t: number) {
  p.currentTime = t;
}
function swapSource(p: VideoPlayer, url: string) {
  p.replaceAsync(url).catch(() => {});
}

/**
 * expo-video player that loops only the trimmed segment and plays at the chosen speed.
 * `refresh` (optional) gets a fresh link if the video fails to load, for example after it expired.
 */
export function useEditedPlayer(src: string | null, edits: ClipEdits, setup?: (p: VideoPlayer) => void, refresh?: () => Promise<string | null>): VideoPlayer {
  // Online clips are kept in the phone's video cache (links stay the same for 6 hours), so a clip
  // you've seen, including the first one when the app opens, plays without downloading again.
  const source = src && /^https?:/.test(src) ? { uri: src, useCaching: true } : src;
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.timeUpdateEventInterval = 0.2;
    setup?.(p);
  });
  useEffect(() => {
    const start = edits.trimStart ?? 0;
    const end = edits.trimEnd ?? null;
    setRate(player, edits.speed);
    if (start > 0 && player.currentTime < start) seek(player, start);
    const sub = player.addListener("timeUpdate", ({ currentTime }) => {
      if ((end != null && currentTime >= end) || currentTime < start - 0.3) seek(player, start);
    });
    const status = player.addListener("statusChange", ({ status: s }) => {
      if (s === "readyToPlay") {
        setRate(player, edits.speed);
        if (start > 0) seek(player, start);
      }
    });
    return () => {
      sub.remove();
      status.remove();
    };
  }, [player, edits.trimStart, edits.trimEnd, edits.speed]);
  useEffect(() => {
    if (!refresh) return;
    let tried = false;
    const sub = player.addListener("statusChange", ({ status }) => {
      if (status !== "error" || tried) return;
      tried = true;
      refresh().then((url) => url && swapSource(player, url));
    });
    return () => sub.remove();
  }, [player, refresh]);
  return player;
}
