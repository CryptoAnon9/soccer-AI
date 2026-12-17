import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentryOptions";

// Errors in the browser (see sentryOptions for what's sent).
Sentry.init({ ...sentryOptions, integrations: [] });

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
