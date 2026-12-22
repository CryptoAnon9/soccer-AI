import "server-only";
import { siteUrl } from "@/lib/email";

/**
 * Asks the converter endpoint to make a clip's quick-start copy. Without `wait` it returns as soon as
 * the job has been handed over. Never throws.
 */
export async function requestFastVersion(path: string, trimEnd?: number | null, wait = false): Promise<{ ok: boolean; error?: string }> {
  const secret = process.env.HOOK_SECRET?.trim();
  const base = siteUrl();
  if (!secret || !base) return { ok: false, error: "HOOK_SECRET or the site address isn't set in Vercel" };
  try {
    const res = await fetch(`${base}/api/hooks/fast-video`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-hook-secret": secret },
      body: JSON.stringify({ path, trimEnd: trimEnd ?? null, wait }),
      cache: "no-store",
    });
    const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    return res.ok && j.ok !== false ? { ok: true } : { ok: false, error: j.error ?? `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
