import { sanitizeEdits, type ClipEdits } from "./edits";
import { supabase } from "./supabase";

export type Clip = {
  id: string;
  caption: string | null;
  visibility: "public" | "private";
  created_at: string;
  video_path: string;
  video_url: string | null;
  edits: ClipEdits;
  athlete: { id: string; first_name: string; last_initial: string; birth_year: number; positions: string[]; level: string; owner_id: string; comments_enabled: boolean; looking_for_team?: boolean };
  like_count: number;
  liked_by_me: boolean;
  comment_count: number;
};

/** Clips the user may see (RLS filters, including blocks/bans), with signed video URLs. */
export async function fetchClips(userId: string | null, opts: { athleteId?: string; followingOf?: string; limit?: number; before?: string } = {}): Promise<Clip[]> {
  let q = supabase
    .from("posts")
    .select(
      `id, caption, visibility, created_at, video_path, trim_start, trim_end, speed, look, label_text, label_pos,
       athlete:athletes!posts_athlete_id_fkey!inner(id, first_name, last_initial, birth_year, positions, level, owner_id, comments_enabled, looking_for_team),
       likes(user_id), comments(count)`,
    )
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 15);
  if (opts.athleteId) q = q.eq("athlete_id", opts.athleteId);
  if (opts.before) q = q.lt("created_at", opts.before);
  if (opts.followingOf) {
    const { data: f } = await supabase.from("follows").select("athlete_id").eq("follower_id", opts.followingOf);
    const ids = (f ?? []).map((r) => r.athlete_id as string);
    if (ids.length === 0) return [];
    q = q.in("athlete_id", ids);
  }
  const { data, error } = await q;
  if (error || !data) return [];

  const { data: signed } = await supabase.storage.from("clips").createSignedUrls(data.map((p) => p.video_path as string), 3600);
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));

   
  return data.map((p: any) => ({
    id: p.id,
    caption: p.caption,
    visibility: p.visibility,
    created_at: p.created_at,
    video_path: p.video_path,
    video_url: urls.get(p.video_path) ?? null,
    edits: sanitizeEdits({ trimStart: p.trim_start, trimEnd: p.trim_end, speed: p.speed, look: p.look, labelText: p.label_text, labelPos: p.label_pos }),
    athlete: p.athlete,
    like_count: p.likes?.length ?? 0,
    liked_by_me: !!userId && p.likes?.some((l: { user_id: string }) => l.user_id === userId),
    comment_count: p.comments?.[0]?.count ?? 0,
  }));
}
