"use client";

import { useEffect, useRef } from "react";
import { AnalyticsIdentify } from "@/components/Analytics";
import { currentSubscription } from "@/lib/pushClient";

/**
 * Runs once per page: keeps usage tracking tied to the right account, and when someone signs out,
 * stops this device's notifications so the next person on a shared phone or iPad doesn't get them.
 */
export default function SessionWatchClient({ id, role, analytics }: { id: string | null; role: string | null; analytics: boolean }) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!id && last.current) currentSubscription().then((s) => s?.unsubscribe()).catch(() => {});
    last.current = id;
  }, [id]);
  return analytics ? <AnalyticsIdentify id={id} role={role} /> : null;
}
