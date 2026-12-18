import { sanitizeEdits, type ClipEdits } from "./edits";
import { supabase } from "./supabase";

export type Clip = {
  id: string;
  caption: string | null;
  visibility: "public" | "private";
  created_at: string;
  video_path: string;
  video_url: string | null;
  poster_url: string | null;
  edits: ClipEdits;
  athlete: { id: string; first_name: string; last_initial: string; birth_year: number; positions: string[]; level: string; owner_id: string; comments_enabled: boolean; looking_for_team?: boolean };
  like_count: number;
  liked_by_me: boolean;
  /** In your Saved list (bookmark). */
  saved_by_me: boolean;
  /** You follow this player. */
  following: boolean;
  comment_count: number;
};

/** How long a signed clip link works; the player re-signs on its own if one expires. */
const URL_TTL = 6 * 60 * 60;
/** The preview image saved next to each video (needs migration 0009). */
export const posterPathFor = (videoPath: string) => `${videoPath}.poster.jpg`;

/** Fresh signed link for one video, for when the old one expired. */
export async function resignVideo(videoPath: string): Promise<string | null> {
  const { data } = await supabase.storage.from("clips").createSignedUrl(videoPath, URL_TTL);
  return data?.signedUrl ?? null;
}

async function signMany(paths: string[]): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map();
  const { data } = await supabase.storage.from("clips").createSignedUrls(paths, URL_TTL);
  return new Map((data ?? []).filter((s) => s.signedUrl && !s.error).map((s) => [s.path as string, s.signedUrl as string]));
}

/** Clips the user may see (RLS filters, including blocks/bans), with signed video URLs. */
export async function fetchClips(userId: string | null, opts: { athleteId?: string; postId?: string; postIds?: string[]; followingOf?: string; limit?: number; before?: string } = {}): Promise<Clip[]> {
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
  if (opts.postId) q = q.eq("id", opts.postId);
  if (opts.postIds) q = q.in("id", opts.postIds.length ? opts.postIds : ["00000000-0000-0000-0000-000000000000"]);
  if (opts.before) q = q.lt("created_at", opts.before);
  if (opts.followingOf) {
    const { data: f } = await supabase.from("follows").select("athlete_id").eq("follower_id", opts.followingOf);
    const ids = (f ?? []).map((r) => r.athlete_id as string);
    if (ids.length === 0) return [];
    q = q.in("athlete_id", ids);
  }
  const { data, error } = await q;
  if (error || !data) return [];

  const paths = data.map((p) => p.video_path as string);
  // Previews are signed separately so a missing preview can never affect the video.
  const [urls, posters, mine] = await Promise.all([signMany(paths), signMany(paths.map(posterPathFor)), myMarks(userId, data)]);

   
  return data.map((p: any) => ({
    id: p.id,
    caption: p.caption,
    visibility: p.visibility,
    created_at: p.created_at,
    video_path: p.video_path,
    video_url: urls.get(p.video_path) ?? null,
    poster_url: posters.get(posterPathFor(p.video_path)) ?? null,
    edits: sanitizeEdits({ trimStart: p.trim_start, trimEnd: p.trim_end, speed: p.speed, look: p.look, labelText: p.label_text, labelPos: p.label_pos }),
    athlete: p.athlete,
    like_count: p.likes?.length ?? 0,
    liked_by_me: !!userId && p.likes?.some((l: { user_id: string }) => l.user_id === userId),
    comment_count: p.comments?.[0]?.count ?? 0,
    saved_by_me: mine.saved.has(p.id),
    following: mine.following.has(p.athlete?.id),
  }));
}

// ---------- start-up head start ----------
// The first page of the feed starts loading the moment the saved sign-in is restored, at the same
// time as the profile, instead of after the feed screen appears. The feed picks it up once.
let headStart: { key: string; at: number; clips: Promise<Clip[]> } | null = null;

export function prefetchFeed(userId: string | null) {
  const key = userId ?? "anon";
  if (headStart?.key === key) return;
  const clips = fetchClips(userId);
  clips.catch(() => {});
  headStart = { key, at: Date.now(), clips };
}

/** The prefetched first page, if it's for this user and still fresh (under a minute old). Used once. */
export function takePrefetchedFeed(userId: string | null): Promise<Clip[]> | null {
  const h = headStart;
  headStart = null;
  if (!h || h.key !== (userId ?? "anon") || Date.now() - h.at > 60_000) return null;
  return h.clips;
}

/**
 * Which of these clips you saved and which players you follow. Looked up separately (not joined into
 * the clip query) so the feed keeps working even before the saved-clips migration has been run.
 */
async function myMarks(userId: string | null, rows: { id: string; athlete: unknown }[]) {
  const none = { saved: new Set<string>(), following: new Set<string>() };
  if (!userId || rows.length === 0) return none;
  const athleteIds = [...new Set(rows.map((r) => (r.athlete as { id: string } | null)?.id).filter(Boolean) as string[])];
  const [saved, follows] = await Promise.all([
    supabase.from("saved_clips").select("post_id").eq("user_id", userId).in("post_id", rows.map((r) => r.id)),
    supabase.from("follows").select("athlete_id").eq("follower_id", userId).in("athlete_id", athleteIds),
  ]);
  return {
    saved: new Set((saved.data ?? []).map((r) => r.post_id as string)),
    following: new Set((follows.data ?? []).map((r) => r.athlete_id as string)),
  };
}
