"use client";

import { useEffect, useRef } from "react";
import posthog from "posthog-js";

/**
 * Ties browser page views to the signed-in account's random ID (no name or email), with only
 * the account type. Signing out starts a fresh anonymous visitor.
 */
export function AnalyticsIdentify({ id, role }: { id: string | null; role: string | null }) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!posthog.__loaded) return;
    if (id && id !== last.current) {
      posthog.identify(id, { account_type: role ?? "none" });
    } else if (!id && last.current) {
      posthog.reset();
    }
    last.current = id;
  }, [id, role]);
  return null;
}

/** Records a browser-side event (for actions that don't go through the server). Never throws. */
export function trackClient(event: string, props: Record<string, string | number | boolean | null> = {}) {
  try {
    if (posthog.__loaded) posthog.capture(event, props);
  } catch { /* analytics never breaks the app */ }
}
