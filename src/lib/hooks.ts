import "server-only";
import { siteUrl } from "@/lib/email";

/** Calls one of the site's own background-job endpoints (e.g. the video converter). Never throws. */
export async function callHook(path: string, body: unknown): Promise<{ ok: boolean; status?: number; data?: unknown; error?: string }> {
  const secret = process.env.HOOK_SECRET?.trim();
  const base = siteUrl();
  if (!secret || !base) return { ok: false, error: "HOOK_SECRET or the site address isn't set in Vercel" };
  try {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-hook-secret": secret },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
