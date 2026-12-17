import * as Sentry from "@sentry/react-native";

/**
 * Crash reporting. OFF until EXPO_PUBLIC_SENTRY_DSN is set (in eas.json or the EAS dashboard).
 * Privacy (youth app): crashes only. No screen recording, no IP, names or emails attached.
 */
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();

Sentry.init({
  dsn: dsn || undefined,
  enabled: !!dsn && !__DEV__,
  sendDefaultPii: false,
  tracesSampleRate: 0.05,
  beforeSend(event) {
    delete event.user;
    if (event.request) {
      delete event.request.data;
      delete event.request.cookies;
    }
    return event;
  },
});

export { Sentry };
