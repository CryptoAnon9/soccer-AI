import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";

const PREFIX = "wz_draft:";
const MAX_AGE = 7 * 86400_000;
const memory = new Map<string, string>();

/** Half-typed comments and messages come back when you return to the screen. Mirrors the website's useDraft. */
export function useDraft(key: string): [string, (v: string) => void] {
  const [value, setValue] = useState(() => memory.get(key) ?? "");
  useEffect(() => {
    if (memory.has(key)) return;
    AsyncStorage.getItem(PREFIX + key).then((raw) => {
      if (!raw) return;
      try {
        const { v, t } = JSON.parse(raw) as { v: string; t: number };
        if (Date.now() - t < MAX_AGE && v) { memory.set(key, v); setValue(v); }
        else AsyncStorage.removeItem(PREFIX + key);
      } catch { /* ignore */ }
    }).catch(() => {});
  }, [key]);
  const set = useCallback((v: string) => {
    setValue(v);
    if (v.trim()) { memory.set(key, v); AsyncStorage.setItem(PREFIX + key, JSON.stringify({ v, t: Date.now() })).catch(() => {}); }
    else { memory.delete(key); AsyncStorage.removeItem(PREFIX + key).catch(() => {}); }
  }, [key]);
  return [value, set];
}

/** Forget every saved draft on this phone (on sign-out). */
export async function clearDrafts() {
  memory.clear();
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch { /* ignore */ }
}
