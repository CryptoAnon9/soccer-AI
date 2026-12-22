import * as Sentry from "@sentry/nextjs";
import posthog from "posthog-js";
import { sentryOptions } from "@/lib/sentryOptions";

// Errors in the browser (see sentryOptions for what's sent).
Sentry.init({ ...sentryOptions, integrations: [] });

// Usage tracking (only when NEXT_PUBLIC_POSTHOG_KEY is set). Deliberately minimal for a youth app:
// page views and a short list of named events. No autocapture of clicks or text, no session
// recordings, no heatmaps, and no IP address stored. Sent through /ingest on our own domain.
const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();

// Team invite codes are secrets (they put a player on a roster), so they never leave the browser.
const scrub = (v: unknown) => (typeof v === "string" ? v.replace(/\/join\/[A-Za-z0-9]+/g, "/join/:code").replace(/%2Fjoin%2F[A-Za-z0-9]+/gi, "%2Fjoin%2F:code") : v);
const URL_PROPS = ["$current_url", "$pathname", "$referrer", "$prev_pageview_pathname", "$initial_current_url", "$initial_pathname", "$session_entry_url", "$session_entry_pathname"];
if (posthogKey) {
  posthog.init(posthogKey, {
    api_host: "/ingest",
    ui_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.includes("eu.") ? "https://eu.posthog.com" : "https://us.posthog.com",
    defaults: "2026-08-30",
    person_profiles: "identified_only",
    capture_pageview: "history_change",
    capture_pageleave: true,
    autocapture: false,
    disable_session_recording: true,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    rageclick: false,
    capture_exceptions: false, // Sentry handles errors
    disable_surveys: true,
    disable_web_experiments: true,
    advanced_disable_flags: true,
    ip: false,
    respect_dnt: true,
    before_send: (event) => {
      if (!event) return event;
      for (const k of URL_PROPS) if (k in event.properties) event.properties[k] = scrub(event.properties[k]);
      for (const bag of [event.$set, event.$set_once]) if (bag) for (const k of Object.keys(bag)) bag[k] = scrub(bag[k]);
      return event;
    },
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
