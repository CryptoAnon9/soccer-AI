import { NextResponse } from "next/server";
import { clientForRequest, signPosterUrls } from "@/lib/supabase/server";

/**
 * What a clip card in a chat shows: player, caption and preview image. Uses the viewer's own
 * access (RLS), so a private clip only previews for people already allowed to see it.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ available: false }, { status: 404 });
  const { supabase } = await clientForRequest(req);
  const { data } = await supabase
    .from("posts")
    .select("id, caption, video_path, visibility, athlete:athletes!posts_athlete_id_fkey(first_name, last_initial, birth_year, positions)")
    .eq("id", id)
    .maybeSingle();
  if (!data) return NextResponse.json({ available: false }, { headers: { "cache-control": "private, no-store" } });
  const posters = data.video_path ? await signPosterUrls([data.video_path]) : {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const a = data.athlete as any;
  return NextResponse.json(
    {
      available: true,
      id: data.id,
      caption: data.caption,
      private: data.visibility !== "public",
      player: a ? `${a.first_name} ${a.last_initial}.` : null,
      birth_year: a?.birth_year ?? null,
      positions: a?.positions ?? [],
      poster_url: data.video_path ? posters[data.video_path] ?? null : null,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
