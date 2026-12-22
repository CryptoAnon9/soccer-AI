import { posterPathFor, signMany } from "@/lib/clips";
import { supabase } from "@/lib/supabase";

export type Suggestion = { id: string; first_name: string; last_initial: string; birth_year: number; positions: string[]; clips: number; poster_url: string | null };

/**
 * Active players worth following (same rules as the website): public clips in the last 45 days,
 * ranked by likes and how much they post, nudged toward your player's age. Never your own cards
 * or anyone you already follow.
 */
export async function suggestedPlayers(userId: string, nearYear: number | null, limit = 6): Promise<Suggestion[]> {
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
  type Row = { video_path: string; likes: { count: number }[]; athlete: { id: string; first_name: string; last_initial: string; birth_year: number; positions: string[]; owner_id: string } };
  const by = new Map<string, { a: Row["athlete"]; score: number; clips: number; path: string }>();
  for (const p of (posts ?? []) as unknown as Row[]) {
    const a = p.athlete;
    if (!a || a.owner_id === userId || followed.has(a.id)) continue;
    const likes = p.likes?.[0]?.count ?? 0;
    const cur = by.get(a.id);
    if (cur) { cur.score += likes + 2; cur.clips += 1; } else by.set(a.id, { a, score: likes + 2, clips: 1, path: p.video_path });
  }
  const weight = (y: number) => (nearYear == null ? 1 : Math.abs(y - nearYear) <= 1 ? 2 : Math.abs(y - nearYear) <= 3 ? 1.2 : 0.7);
  const ranked = [...by.values()].sort((x, y) => y.score * weight(y.a.birth_year) - x.score * weight(x.a.birth_year)).slice(0, limit);
  const posters = await signMany(ranked.map((r) => posterPathFor(r.path)));
  return ranked.map((r) => ({
    id: r.a.id, first_name: r.a.first_name, last_initial: r.a.last_initial, birth_year: r.a.birth_year,
    positions: r.a.positions ?? [], clips: r.clips, poster_url: posters.get(posterPathFor(r.path)) ?? null,
  }));
}

/** Your first player card's birth year, to suggest players near that age. */
export async function myPlayerYear(userId: string): Promise<number | null> {
  const { data } = await supabase.from("athletes").select("birth_year").eq("owner_id", userId).order("created_at").limit(1).maybeSingle();
  return (data?.birth_year as number | undefined) ?? null;
}
