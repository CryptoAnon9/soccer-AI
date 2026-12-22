import { getSessionProfile } from "@/lib/supabase/server";
import { AnalyticsIdentify } from "@/components/Analytics";

/** Streams in after the page, so it never slows it down. Shares the page's session lookup. */
export default async function AnalyticsUser() {
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return null;
  const { user, profile } = await getSessionProfile();
  return <AnalyticsIdentify id={user?.id ?? null} role={profile?.role ?? null} />;
}
