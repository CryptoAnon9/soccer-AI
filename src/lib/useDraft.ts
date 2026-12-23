"use client";
import { useCallback, useEffect, useState } from "react";

const PREFIX = "wz_draft:";
const MAX_AGE = 7 * 86400_000;

/**
 * A text box value that survives leaving the page: half-typed comments and messages come back
 * when you return. Cleared when set to "" (after sending). Kept on this device only, for a week.
 */
export function useDraft(key: string): [string, (v: string) => void] {
  const [value, setValue] = useState("");
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      if (!raw) return;
      const { v, t } = JSON.parse(raw) as { v: string; t: number };
      if (Date.now() - t < MAX_AGE && v) setValue(v);
      else localStorage.removeItem(PREFIX + key);
    } catch { /* private mode etc. */ }
  }, [key]);
  const set = useCallback((v: string) => {
    setValue(v);
    try {
      if (v.trim()) localStorage.setItem(PREFIX + key, JSON.stringify({ v, t: Date.now() }));
      else localStorage.removeItem(PREFIX + key);
    } catch { /* ignore */ }
  }, [key]);
  return [value, set];
}

/** Forget every saved draft on this device (on sign-out, so the next person doesn't see them). */
export function clearDrafts() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) localStorage.removeItem(k);
    }
  } catch { /* ignore */ }
}
