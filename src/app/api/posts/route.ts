import { NextResponse } from "next/server";
import { clientForRequest } from "@/lib/supabase/server";
import { createModeratedPost, type NewPost } from "@/lib/posts";

export const runtime = "nodejs";
export const maxDuration = 60;

// Mobile app: POST { athleteId, videoPath, caption, visibility, frames[] } with Bearer token
export async function POST(req: Request) {
  const { supabase, user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as NewPost | null;
  if (!body) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const res = await createModeratedPost(supabase, user.id, body);
  return NextResponse.json(res, { status: res.error ? 422 : 200 });
}
