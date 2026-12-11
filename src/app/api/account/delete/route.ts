import { NextResponse } from "next/server";
import { clientForRequest, deleteAccount } from "@/lib/supabase/server";

export const runtime = "nodejs";

// In-app account deletion (App Store Guideline 5.1.1(v)). Removes clip files, then the user; all rows cascade.
export async function POST(req: Request) {
  const { user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  try {
    await deleteAccount(user.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
