import { NextResponse } from "next/server";
import { clientForRequest, signClipUrls, signPosterUrls } from "@/lib/supabase/server";

/** Fresh signed links for one clip, for players whose link expired. Visibility is checked by RLS. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await clientForRequest(req);
  const { data } = await supabase.from("posts").select("video_path").eq("id", id).maybeSingle();
  if (!data?.video_path) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [urls, posters] = await Promise.all([signClipUrls([data.video_path]), signPosterUrls([data.video_path])]);
  return NextResponse.json(
    { video_url: urls[data.video_path] ?? null, poster_url: posters[data.video_path] ?? null },
    { headers: { "cache-control": "no-store" } },
  );
}
