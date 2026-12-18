import { useSyncExternalStore } from "react";

/**
 * Follow changes made on this device, shared by every clip of the same player. Follow Ava on one clip and
 * her other clips in the feed stop showing the "+" straight away, like TikTok, without refetching.
 */
const changed = new Map<string, boolean>();
const listeners = new Set<() => void>();
let version = 0;

export function setFollowing(athleteId: string, on: boolean) {
  changed.set(athleteId, on);
  version++;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Whether you follow this player: what you did on this device wins over what the server said. */
export function useFollowing(athleteId: string, fromServer: boolean) {
  useSyncExternalStore(subscribe, () => version, () => 0);
  return changed.get(athleteId) ?? fromServer;
}
