import { NextResponse } from "next/server";
import { clientForRequest } from "@/lib/supabase/server";
import { suggestedPlayers } from "@/lib/suggestions";

/** Players to follow, for the empty Following tab. Signed-in only. */
export async function GET(req: Request) {
  const { supabase, user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ players: [] }, { status: 401 });
  const { data: mine } = await supabase.from("athletes").select("birth_year").eq("owner_id", user.id).order("created_at").limit(1).maybeSingle();
  const players = await suggestedPlayers(supabase, user.id, { nearYear: mine?.birth_year ?? null, limit: 8 });
  return NextResponse.json({ players }, { headers: { "cache-control": "private, no-store" } });
}
