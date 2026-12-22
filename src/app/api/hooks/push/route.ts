import { NextResponse } from "next/server";
import { pushToUser } from "@/lib/webPush";

export const runtime = "nodejs";

/** Called by the database's send_push() (migration 0020) to reach browsers with push turned on. */
export async function POST(req: Request) {
  const secret = process.env.HOOK_SECRET?.trim();
  if (!secret || req.headers.get("x-hook-secret") !== secret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { user_id?: string; title?: string; body?: string; url?: string } | null;
  if (!b?.user_id || !b.title) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const r = await pushToUser(b.user_id, { title: b.title.slice(0, 120), body: (b.body ?? "").slice(0, 200), url: b.url ?? "/activity" });
  return NextResponse.json({ ok: true, ...r });
}
