"use client";

import { useEffect } from "react";

/**
 * Registers the service worker for everyone (not just people with notifications on), so the first
 * feed clips can be kept on the phone for an instant next launch. Skipped when the phone asks to
 * save data.
 */
export default function MediaCacheSetup() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const go = () => navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    if ("requestIdleCallback" in window) (window as Window & { requestIdleCallback: (f: () => void) => void }).requestIdleCallback(go);
    else setTimeout(go, 2000);
  }, []);
  return null;
}

/** Ask the service worker to keep these clip files (called once the feed has settled). */
export function rememberMedia(urls: (string | null | undefined)[]) {
  try {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData || !navigator.serviceWorker?.controller) return;
    navigator.serviceWorker.controller.postMessage({ type: "remember-media", urls: urls.filter(Boolean) });
  } catch { /* never matters */ }
}
