import "server-only";
import { after } from "next/server";

/**
 * Usage tracking (PostHog). Off unless NEXT_PUBLIC_POSTHOG_KEY is set.
 *
 * What's sent: the event name, the account's random ID (never a name, email or message text),
 * and a few plain counts or kinds (for example "role: parent"). It's used to see which features
 * families and coaches actually use during the pilot. No ads, no selling, no session recording.
 */
const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
export const POSTHOG_HOST = (process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || "https://us.i.posthog.com").replace(/\/$/, "");

export type TrackProps = Record<string, string | number | boolean | null>;

/** Records an event for a signed-in account, after the response has been sent. Never throws. */
export function track(userId: string | null | undefined, event: string, props: TrackProps = {}) {
  if (!KEY || !userId) return;
  const send = () =>
    fetch(`${POSTHOG_HOST}/i/v0/e/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ api_key: KEY, event, distinct_id: userId, properties: { ...props, source: "server" }, timestamp: new Date().toISOString() }),
      cache: "no-store",
    }).then(() => undefined, () => undefined);
  try {
    after(send);
  } catch {
    // Outside a request (shouldn't happen): send now without waiting.
    void send();
  }
}
