import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Handles email confirmation and password-reset links.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  // only allow same-site paths
  const dest = next && next.startsWith("/") && !next.startsWith("//") ? next : "/onboarding";
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error && dest === "/reset-password") return NextResponse.redirect(new URL("/reset-password", url.origin));
  }
  return NextResponse.redirect(new URL(dest, url.origin));
}
