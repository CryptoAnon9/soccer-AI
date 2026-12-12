import { NextResponse } from "next/server";
import { clientForRequest } from "@/lib/supabase/server";
import { fetchClips } from "@/lib/clips";
import { FEED_PAGE } from "@/lib/constants";

/** Next page of the highlights feed (newest first), for infinite scroll. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const before = url.searchParams.get("before") ?? undefined;
  const following = url.searchParams.get("feed") === "following";
  const { supabase, user } = await clientForRequest(req);
  if (following && !user) return NextResponse.json({ clips: [] });
  const clips = await fetchClips(supabase, user?.id ?? null, { before, limit: FEED_PAGE, ...(following && user ? { followingOf: user.id } : {}) });
  return NextResponse.json({ clips }, { headers: { "cache-control": "no-store" } });
}
