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

/** expo-video player that loops only the trimmed segment and plays at the chosen speed. */
export function useEditedPlayer(src: string | null, edits: ClipEdits, setup?: (p: VideoPlayer) => void): VideoPlayer {
  const player = useVideoPlayer(src, (p) => {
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
  return player;
}
