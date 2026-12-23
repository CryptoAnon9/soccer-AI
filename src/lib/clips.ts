import type { SupabaseClient } from "@supabase/supabase-js";
import { signClipMedia } from "@/lib/supabase/server";
import { pagesFor } from "@/lib/people";
import { sanitizeEdits, type ClipEdits } from "@/lib/edits";
import { ageGroup, athleteName } from "@/lib/constants";

export type Clip = {
  id: string;
  caption: string | null;
  visibility: "public" | "private";
  created_at: string;
  video_url: string | null;
  poster_url: string | null;
  edits: ClipEdits;
  athlete: {
    id: string;
    first_name: string;
    last_initial: string;
    birth_year: number;
    positions: string[];
    level: string;
    owner_id: string;
    comments_enabled: boolean;
    looking_for_team?: boolean;
  } | null;
  /** Set instead of athlete for a team clip (posted by the team's coach, migration 0024). */
  team?: { id: string; club_name: string; team_name: string; birth_year: number; gender: string; coach_id: string } | null;
  like_count: number;
  liked_by_me: boolean;
  /** In your Saved list (bookmark). */
  saved_by_me: boolean;
  /** You follow this player. */
  following: boolean;
  /** author_page: where tapping the commenter's name goes (their player card or team), if anywhere. */
  comments: { id: string; body: string; user_id: string; author: string; created_at: string; author_page?: string | null; likes?: number; liked?: boolean }[];
};

/** Loads clips the current user is allowed to see (RLS does the filtering) and signs their video URLs. */
export async function fetchClips(
  supabase: SupabaseClient,
  userId: string | null,
  opts: { athleteId?: string; teamId?: string; postId?: string; postIds?: string[]; followingOf?: string; limit?: number; before?: string } = {},
): Promise<Clip[]> {
  // With migration 0024 a clip can belong to a team instead of a player. Before that migration the
  // team link doesn't exist, so fall back to the player-only query rather than showing an empty feed.
  let res = await clipQuery(supabase, opts, true);
  if (res.error && (res.error.code === "PGRST200" || res.error.code === "42703" || res.error.code === "PGRST100")) res = await clipQuery(supabase, opts, false);
  return finishClips(supabase, userId, res, opts);
}

async function clipQuery(
  supabase: SupabaseClient,
  opts: { athleteId?: string; teamId?: string; postId?: string; postIds?: string[]; followingOf?: string; limit?: number; before?: string },
  withTeams: boolean,
) {
  if (opts.teamId && !withTeams) return { data: [], error: null };
  let q = supabase
    .from("posts")
    .select(
      `id, caption, visibility, created_at, video_path, trim_start, trim_end, speed, look, label_text, label_pos,
       athlete:athletes!posts_athlete_id_fkey${withTeams ? "" : "!inner"}(id, first_name, last_initial, birth_year, positions, level, owner_id, comments_enabled, looking_for_team),
       ${withTeams ? "team:teams!posts_team_id_fkey(id, club_name, team_name, birth_year, gender, coach_id)," : ""}
       likes(user_id),
       comments(id, body, user_id, created_at, author:profiles!comments_user_id_fkey(display_name))`,
    )
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 30);
  if (opts.athleteId) q = q.eq("athlete_id", opts.athleteId);
  if (opts.teamId) q = q.eq("team_id", opts.teamId);
  if (opts.postId) q = q.eq("id", opts.postId);
  if (opts.postIds) q = q.in("id", opts.postIds.length ? opts.postIds : ["00000000-0000-0000-0000-000000000000"]);
  if (opts.before) q = q.lt("created_at", opts.before);
  if (opts.followingOf) {
    // Who you follow plus your teammates (migration 0019); just who you follow before it runs.
    const viaTeams = await supabase.rpc("following_athletes");
    const ids = viaTeams.error
      ? ((await supabase.from("follows").select("athlete_id").eq("follower_id", opts.followingOf)).data ?? []).map((r) => r.athlete_id as string)
      : ((viaTeams.data ?? []) as string[]);
    if (ids.length === 0) return { data: [], error: null };
    q = q.in("athlete_id", ids);
  }
  return await q;
}

async function finishClips(
  supabase: SupabaseClient,
  userId: string | null,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  { data: raw, error }: { data: any[] | null; error: { code?: string; message: string; details?: string; hint?: string } | null },
  opts: object,
): Promise<Clip[]> {
  // A clip whose player or team you can't see (blocked, say) comes back with neither: skip it.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = raw?.filter((p: any) => p.athlete || p.team) ?? null;
  // Log loudly: an empty feed with a hidden error looks exactly like "my clips vanished".
  if (error) console.error("fetchClips failed", { code: error.code, message: error.message, details: error.details, hint: error.hint, opts });
  if (error || !data) return [];

  const paths = data.map((p) => p.video_path as string);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const commenters = data.flatMap((p: any) => (p.comments ?? []).map((c: { user_id: string }) => c.user_id));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const commentIds = data.flatMap((p: any) => (p.comments ?? []).map((c: { id: string }) => c.id));
  const [{ videos: urls, posters }, mine, pages, cl] = await Promise.all([
    signClipMedia(paths), myMarks(supabase, userId, data), pagesFor(supabase, commenters),
    // Comment hearts (migration 0023). Fetched on their own so the feed still loads before that migration runs.
    commentIds.length ? supabase.from("comment_likes").select("comment_id, user_id").in("comment_id", commentIds) : Promise.resolve({ data: [] as { comment_id: string; user_id: string }[] }),
  ]);
  const heartCount = new Map<string, number>();
  const heartMine = new Set<string>();
  for (const l of (cl.data ?? []) as { comment_id: string; user_id: string }[]) {
    heartCount.set(l.comment_id, (heartCount.get(l.comment_id) ?? 0) + 1);
    if (l.user_id === userId) heartMine.add(l.comment_id);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return data.map((p: any) => ({
    id: p.id,
    caption: p.caption,
    visibility: p.visibility,
    created_at: p.created_at,
    video_url: urls[p.video_path] ?? null,
    poster_url: posters[p.video_path] ?? null,
    edits: sanitizeEdits({ trimStart: p.trim_start, trimEnd: p.trim_end, speed: p.speed, look: p.look, labelText: p.label_text, labelPos: p.label_pos }),
    athlete: p.athlete ?? null,
    team: p.team ?? null,
    like_count: p.likes?.length ?? 0,
    liked_by_me: !!userId && p.likes?.some((l: { user_id: string }) => l.user_id === userId),
    saved_by_me: mine.saved.has(p.id),
    following: mine.following.has(p.athlete?.id),
    comments: (p.comments ?? [])
      .map((c: { id: string; body: string; user_id: string; created_at: string; author: { display_name: string } | null }) => ({
        id: c.id,
        body: c.body,
        user_id: c.user_id,
        created_at: c.created_at,
        author: c.author?.display_name ?? "Someone",
        author_page: pages.get(c.user_id) ?? null,
        likes: heartCount.get(c.id) ?? 0,
        liked: heartMine.has(c.id),
      }))
      .sort((a: { created_at: string }, b: { created_at: string }) => a.created_at.localeCompare(b.created_at)),
  }));
}

/**
 * Which of these clips you saved and which players you follow. Looked up separately (not joined into
 * the clip query) so the feed keeps working even before the saved-clips migration has been run.
 */
async function myMarks(supabase: SupabaseClient, userId: string | null, rows: { id: string; athlete: unknown }[]) {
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

/** Name, link and age-group badge of who a clip is about: its player, or its team for a team clip. */
export function clipSubject(c: Pick<Clip, "athlete" | "team">): { name: string; href: string; badge: string; isTeam: boolean } {
  if (c.athlete) return { name: athleteName(c.athlete), href: `/athletes/${c.athlete.id}`, badge: ageGroup(c.athlete.birth_year), isTeam: false };
  const t = c.team;
  return { name: t ? `${t.club_name} ${t.team_name}` : "Team", href: t ? `/teams/${t.id}` : "/teams", badge: t ? ageGroup(t.birth_year) : "", isTeam: true };
}
