import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Clip } from "@/lib/clips";

/**
 * The last Latest feed this phone saw, so the app opens straight onto a clip (from the phone's
 * video cache) while the fresh feed loads, like TikTok. Kept for up to 6 hours, inside the time its
 * video links still work.
 */
const KEY = (userId: string | null) => `wz-feed:${userId ?? "anon"}`;
const MAX_AGE = 6 * 60 * 60 * 1000;

export async function readFeedCache(userId: string | null): Promise<Clip[] | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY(userId));
    if (!raw) return null;
    const { at, clips } = JSON.parse(raw) as { at: number; clips: Clip[] };
    return Date.now() - at < MAX_AGE && clips?.length ? clips : null;
  } catch {
    return null;
  }
}

export function writeFeedCache(userId: string | null, clips: Clip[]) {
  AsyncStorage.setItem(KEY(userId), JSON.stringify({ at: Date.now(), clips: clips.slice(0, 8) })).catch(() => {});
}

/** Fresh clips, but the one already on screen stays first so nothing jumps under your thumb. */
export function mergeKeepingCurrent(current: Clip | undefined, fresh: Clip[]): Clip[] {
  if (!current) return fresh;
  const same = fresh.find((c) => c.id === current.id);
  return [same ?? current, ...fresh.filter((c) => c.id !== current.id)];
}
