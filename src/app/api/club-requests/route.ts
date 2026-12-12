import { NextResponse } from "next/server";
import { clientForRequest } from "@/lib/supabase/server";

export const runtime = "nodejs";

// POST { club, url, town } from the website or the app. One request per family per club.
export async function POST(req: Request) {
  const { supabase, user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { club?: string; url?: string; town?: string };
  let domain: string;
  try {
    const u = new URL(String(body.url));
    if (!/^https?:$/.test(u.protocol)) throw new Error();
    domain = u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return NextResponse.json({ error: "That club link doesn't look right." }, { status: 400 });
  }
  const { error } = await supabase.from("club_requests").insert({
    user_id: user.id,
    club_name: String(body.club ?? domain).slice(0, 120),
    url: String(body.url).slice(0, 500),
    domain,
    town: body.town ? String(body.town).slice(0, 80) : null,
  });
  if (error && error.code !== "23505") return NextResponse.json({ error: "Couldn't save that request." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
