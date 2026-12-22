import { NextResponse } from "next/server";
import { clientForRequest, serviceClient } from "@/lib/supabase/server";
import { withLinks } from "@/lib/reels";

/** One reel's status (and links once ready). Visibility is checked by the database. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { data } = await supabase.from("reels").select("*").eq("id", id).maybeSingle();
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // A reel stuck "making" for 10 minutes failed somewhere: say so instead of spinning forever.
  if (data.status === "making" && Date.now() - new Date(data.created_at).getTime() > 10 * 60_000) {
    await serviceClient().from("reels").update({ status: "failed", error: "Took too long. Try again." }).eq("id", id).eq("status", "making");
    data.status = "failed"; data.error = "Took too long. Try again.";
  }
  const [reel] = await withLinks([data]);
  return NextResponse.json({ reel }, { headers: { "cache-control": "private, no-store" } });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { data } = await supabase.from("reels").delete().eq("id", id).select("video_path, owner_id");
  const row = data?.[0];
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (row.video_path) await serviceClient().storage.from("clips").remove([row.video_path, `${row.video_path}.poster.jpg`]);
  return NextResponse.json({ ok: true });
}
