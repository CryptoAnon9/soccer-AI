import { after, NextResponse } from "next/server";
import { serviceClient } from "@/lib/supabase/server";
import { makeFastVersion } from "@/lib/fastVideo";

export const runtime = "nodejs";
// Converting a clip takes roughly 10-60 seconds.
export const maxDuration = 300;

/**
 * Makes the quick-start copy of one clip (see src/lib/fastVideo.ts). Called by the site itself right
 * after a clip is posted, and by the admin "Speed up older clips" button. This is the only place that
 * loads the video converter, so it never adds weight to the pages people open.
 * Body: { path, trimEnd?, wait? }. With wait, answers when the copy is done; otherwise straight away.
 */
export async function POST(req: Request) {
  const secret = process.env.HOOK_SECRET?.trim();
  if (!secret || req.headers.get("x-hook-secret") !== secret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { path?: string; trimEnd?: number | null; wait?: boolean } | null;
  if (!body?.path) return NextResponse.json({ error: "path required" }, { status: 400 });

  // Only clips that were actually posted, or that a coach has sent to a family (migration 0024).
  const db = serviceClient();
  const [{ data: post }, { data: offer }] = await Promise.all([
    db.from("posts").select("video_path").eq("video_path", body.path).maybeSingle(),
    db.from("clip_offers").select("video_path").eq("video_path", body.path).maybeSingle(),
  ]);
  if (!post && !offer) return NextResponse.json({ error: "no such clip" }, { status: 404 });

  if (body.wait) return NextResponse.json(await makeFastVersion(body.path, body.trimEnd));
  after(async () => {
    const r = await makeFastVersion(body.path!, body.trimEnd);
    if (!r.ok) console.error("quick-start copy failed", body.path, r.error);
  });
  return NextResponse.json({ ok: true, queued: true }, { status: 202 });
}
