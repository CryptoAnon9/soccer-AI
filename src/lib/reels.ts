import "server-only";
import { posterPathFor, serviceClient } from "@/lib/supabase/server";

export type Reel = { id: string; athlete_id: string; status: "making" | "ready" | "failed"; visibility: "public" | "private"; error: string | null; seconds: number | null; created_at: string; video_url: string | null; poster_url: string | null; clips: number };

/** Adds signed video and poster links to finished reels the caller is already allowed to see. */
export async function withLinks(rows: Record<string, unknown>[]): Promise<Reel[]> {
  const paths = rows.filter((r) => r.status === "ready" && r.video_path).map((r) => r.video_path as string);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await serviceClient().storage.from("clips").createSignedUrls(paths.flatMap((p) => [p, posterPathFor(p)]), 12 * 3600);
    data?.forEach((d) => { if (d.path && d.signedUrl && !d.error) signed.set(d.path, d.signedUrl); });
  }
  return rows.map((r) => ({
    id: r.id as string, athlete_id: r.athlete_id as string, status: r.status as Reel["status"], visibility: r.visibility as Reel["visibility"],
    error: (r.error as string | null) ?? null, seconds: (r.seconds as number | null) ?? null, created_at: r.created_at as string,
    video_url: r.video_path ? signed.get(r.video_path as string) ?? null : null,
    poster_url: r.video_path ? signed.get(posterPathFor(r.video_path as string)) ?? null : null,
    clips: ((r.post_ids as string[]) ?? []).length,
  }));
}
