import type { SupabaseClient } from "@supabase/supabase-js";
import { signClipMedia } from "@/lib/supabase/server";

export type Suggestion = {
  id: string;
  first_name: string;
  last_initial: string;
  birth_year: number;
  positions: string[];
  clips: number;
  poster_url: string | null;
  post_id: string;
};

/**
 * Active players worth following: posted public clips in the last 45 days, ranked by likes and how
 * much they post, nudged toward the family's own player's age. Never your own cards or anyone you
 * already follow. Blocks and private clips are handled by the database's own rules.
 */
export async function suggestedPlayers(supabase: SupabaseClient, userId: string, opts: { nearYear?: number | null; limit?: number } = {}): Promise<Suggestion[]> {
  const limit = opts.limit ?? 6;
  const since = new Date(Date.now() - 45 * 86400e3).toISOString();
  const [{ data: posts }, { data: follows }] = await Promise.all([
    supabase
      .from("posts")
      .select("id, created_at, video_path, likes(count), athlete:athletes!posts_athlete_id_fkey!inner(id, first_name, last_initial, birth_year, positions, owner_id)")
      .eq("visibility", "public")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("follows").select("athlete_id").eq("follower_id", userId),
  ]);
  const followed = new Set((follows ?? []).map((f) => f.athlete_id as string));

  type Row = { id: string; created_at: string; video_path: string; likes: { count: number }[]; athlete: { id: string; first_name: string; last_initial: string; birth_year: number; positions: string[]; owner_id: string } };
  const by = new Map<string, { a: Row["athlete"]; score: number; clips: number; latest: Row }>();
  for (const p of (posts ?? []) as unknown as Row[]) {
    const a = p.athlete;
    if (!a || a.owner_id === userId || followed.has(a.id)) continue;
    const likes = p.likes?.[0]?.count ?? 0;
    const cur = by.get(a.id);
    if (cur) { cur.score += likes + 2; cur.clips += 1; }
    else by.set(a.id, { a, score: likes + 2, clips: 1, latest: p });
  }
  const near = opts.nearYear;
  const ranked = [...by.values()]
    .map((x) => ({ ...x, score: x.score * (near ? (Math.abs(x.a.birth_year - near) <= 1 ? 2 : Math.abs(x.a.birth_year - near) <= 3 ? 1.2 : 0.7) : 1) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  const { posters } = await signClipMedia(ranked.map((r) => r.latest.video_path));
  return ranked.map((r) => ({
    id: r.a.id,
    first_name: r.a.first_name,
    last_initial: r.a.last_initial,
    birth_year: r.a.birth_year,
    positions: r.a.positions ?? [],
    clips: r.clips,
    poster_url: posters[r.latest.video_path] ?? null,
    post_id: r.latest.id,
  }));
}
