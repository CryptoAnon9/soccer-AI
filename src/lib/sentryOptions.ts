/**
 * Shared Sentry settings. Error tracking is OFF until NEXT_PUBLIC_SENTRY_DSN is set in Vercel.
 * Privacy (youth app): crash reports only. No session replay, no IP addresses, cookies,
 * names or emails attached (sendDefaultPii: false), and request bodies are dropped.
 */
import type { ErrorEvent } from "@sentry/nextjs";

export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN?.trim() || undefined,
  enabled: !!process.env.NEXT_PUBLIC_SENTRY_DSN?.trim(),
  environment: process.env.VERCEL_ENV || process.env.NODE_ENV,
  sendDefaultPii: false,
  tracesSampleRate: 0.05, // a small sample of page loads, to spot slow pages
  beforeSend(event: ErrorEvent) {
    if (event.request) {
      delete event.request.data;
      delete event.request.cookies;
      if (event.request.headers) delete event.request.headers.authorization;
    }
    delete event.user;
    return event;
  },
};
