import { after, NextResponse } from "next/server";
import { makeReel } from "@/lib/reelMaker";

export const runtime = "nodejs";
// Downloading the clips and putting a reel together takes about 10-90 seconds.
export const maxDuration = 300;

/** Makes a highlight reel in the background. Called by the site right after a family asks for one. */
export async function POST(req: Request) {
  const secret = process.env.HOOK_SECRET?.trim();
  if (!secret || req.headers.get("x-hook-secret") !== secret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { id?: string } | null;
  if (!b?.id) return NextResponse.json({ error: "id required" }, { status: 400 });
  after(async () => { await makeReel(b.id!); });
  return NextResponse.json({ ok: true, queued: true }, { status: 202 });
}
