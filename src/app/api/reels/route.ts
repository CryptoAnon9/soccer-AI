import { after, NextResponse } from "next/server";
import { clientForRequest } from "@/lib/supabase/server";
import { callHook } from "@/lib/hooks";
import { withLinks } from "@/lib/reels";
import { track } from "@/lib/analytics";

const missing = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205";

/** A player's reels (family sees all of theirs; others see only public, finished ones). ?athlete=<id> */
export async function GET(req: Request) {
  const { supabase, user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const athlete = new URL(req.url).searchParams.get("athlete");
  if (!athlete) return NextResponse.json({ error: "athlete required" }, { status: 400 });
  const { data, error } = await supabase.from("reels").select("*").eq("athlete_id", athlete).order("created_at", { ascending: false }).limit(20);
  if (error) return NextResponse.json({ reels: [], error: missing(error) ? "Highlight reels need a database update (migration 0021)." : undefined });
  return NextResponse.json({ reels: await withLinks(data ?? []) }, { headers: { "cache-control": "private, no-store" } });
}

/** Start a reel: { athleteId, postIds: [2-8 in order], subtitle? } */
export async function POST(req: Request) {
  const { supabase, user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { athleteId?: string; postIds?: string[]; subtitle?: string } | null;
  const ids = [...new Set(b?.postIds ?? [])];
  if (!b?.athleteId || ids.length < 2 || ids.length > 8) return NextResponse.json({ error: "Pick 2 to 8 clips." }, { status: 400 });
  // Public only if every chosen clip is public (the database checks this too).
  const { data: posts } = await supabase.from("posts").select("id, visibility").in("id", ids).eq("athlete_id", b.athleteId);
  if ((posts ?? []).length !== ids.length) return NextResponse.json({ error: "Some of those clips aren't available. Pick again." }, { status: 400 });
  const visibility = (posts ?? []).every((p) => p.visibility === "public") ? "public" : "private";
  const { data, error } = await supabase.from("reels")
    .insert({ athlete_id: b.athleteId, owner_id: user.id, post_ids: ids, subtitle: b.subtitle?.trim().slice(0, 80) || null, visibility })
    .select("id").single();
  if (error) {
    if (missing(error)) return NextResponse.json({ error: "Highlight reels need a database update (migration 0021)." }, { status: 503 });
    if (error.code === "42501") return NextResponse.json({ error: "You can make up to 10 reels a day, only for your own player." }, { status: 403 });
    return NextResponse.json({ error: "Couldn't start the reel." }, { status: 400 });
  }
  after(async () => {
    const r = await callHook("/api/hooks/reel", { id: data.id });
    if (!r.ok) console.error("reel hook not reached", r.status, r.error);
  });
  track(user.id, "reel_started", { clips: ids.length, visibility });
  return NextResponse.json({ id: data.id }, { status: 201 });
}
