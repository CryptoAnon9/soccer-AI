import { getSessionProfile } from "@/lib/supabase/server";
import SessionWatchClient from "@/components/SessionWatch";

/** Streams in after the page, so it never slows it down. Shares the page's session lookup. */
export default async function AnalyticsUser() {
  const { user, profile } = await getSessionProfile();
  return <SessionWatchClient id={user?.id ?? null} role={profile?.role ?? null} analytics={!!process.env.NEXT_PUBLIC_POSTHOG_KEY} />;
}
