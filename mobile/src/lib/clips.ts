import { sanitizeEdits, type ClipEdits } from "./edits";
import { supabase } from "./supabase";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Clip = {
  id: string;
  caption: string | null;
  visibility: "public" | "private";
  created_at: string;
  video_path: string;
  video_url: string | null;
  poster_url: string | null;
  edits: ClipEdits;
  athlete: { id: string; first_name: string; last_initial: string; birth_year: number; positions: string[]; level: string; owner_id: string; comments_enabled: boolean; looking_for_team?: boolean } | null;
  /** Set instead of athlete for a team clip (posted by the team's coach, migration 0024). */
  team?: { id: string; club_name: string; team_name: string; birth_year: number; gender: string; coach_id: string } | null;
  like_count: number;
  liked_by_me: boolean;
  /** In your Saved list (bookmark). */
  saved_by_me: boolean;
  /** You follow this player. */
  following: boolean;
  comment_count: number;
};

/** How long a signed clip link works; the player re-signs on its own if one expires. */
const URL_TTL = 12 * 60 * 60;
/**
 * A link is reused for 6 hours (each one still has 6+ hours left), so the same clip keeps the same
 * address and the video player can replay it from the phone's cache instead of downloading again.
 */
const REUSE_MS = 6 * 60 * 60 * 1000;
const LINKS_KEY = "wz-signed-links";
let links: Map<string, { url: string; at: number }> | null = null;
async function linkCache() {
  if (links) return links;
  try {
    const raw = await AsyncStorage.getItem(LINKS_KEY);
    const now = Date.now();
    links = new Map((raw ? (JSON.parse(raw) as [string, { url: string; at: number }][]) : []).filter(([, v]) => now - v.at < REUSE_MS));
  } catch {
    links = new Map();
  }
  return links;
}
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function saveLinks() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (!links) return;
    const now = Date.now();
    const keep = [...links].filter(([, v]) => now - v.at < REUSE_MS).slice(-400);
    AsyncStorage.setItem(LINKS_KEY, JSON.stringify(keep)).catch(() => {});
  }, 1000);
}

/** The preview image saved next to each video (needs migration 0009). */
export const posterPathFor = (videoPath: string) => `${videoPath}.poster.jpg`;

/** The small quick-start copy the site makes of each clip (needs migration 0018 to load it here). */
export const fastPathFor = (videoPath: string) => `${videoPath}.fast.mp4`;

/** Fresh signed link for one video, for when the old one expired. Prefers the quick-start copy. */
export async function resignVideo(videoPath: string): Promise<string | null> {
  const m = await signMany([fastPathFor(videoPath), videoPath], { fresh: true });
  return m.get(fastPathFor(videoPath)) ?? m.get(videoPath) ?? null;
}

export async function signMany(paths: string[], opts: { fresh?: boolean } = {}): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (paths.length === 0) return out;
  const cache = await linkCache();
  const now = Date.now();
  const need: string[] = [];
  for (const p of new Set(paths)) {
    const hit = !opts.fresh && cache.get(p);
    if (hit && now - hit.at < REUSE_MS) out.set(p, hit.url);
    else need.push(p);
  }
  if (need.length) {
    const { data } = await supabase.storage.from("clips").createSignedUrls(need, URL_TTL);
    for (const s of data ?? []) {
      if (!s.signedUrl || s.error || !s.path) continue;
      out.set(s.path, s.signedUrl);
      cache.set(s.path, { url: s.signedUrl, at: now });
    }
    saveLinks();
  }
  return out;
}

/** Clips the user may see (RLS filters, including blocks/bans), with signed video URLs. */
type ClipOpts = { athleteId?: string; teamId?: string; postId?: string; postIds?: string[]; followingOf?: string; limit?: number; before?: string };

export async function fetchClips(userId: string | null, opts: ClipOpts = {}): Promise<Clip[]> {
  // With migration 0024 a clip can belong to a team. Before it, fall back to the player-only query.
  let res = await clipQuery(opts, true);
  if (res.error && ["PGRST200", "42703", "PGRST100"].includes(res.error.code ?? "")) res = await clipQuery(opts, false);
  return finishClips(userId, res);
}

async function clipQuery(opts: ClipOpts, withTeams: boolean) {
  if (opts.teamId && !withTeams) return { data: [], error: null };
  let q = supabase
    .from("posts")
    .select(
      `id, caption, visibility, created_at, video_path, trim_start, trim_end, speed, look, label_text, label_pos,
       athlete:athletes!posts_athlete_id_fkey${withTeams ? "" : "!inner"}(id, first_name, last_initial, birth_year, positions, level, owner_id, comments_enabled, looking_for_team),
       ${withTeams ? "team:teams!posts_team_id_fkey(id, club_name, team_name, birth_year, gender, coach_id)," : ""}
       likes(user_id), comments(count)`,
    )
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 15);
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

async function finishClips(userId: string | null, { data: raw, error }: { data: any[] | null; error: { code?: string } | null }): Promise<Clip[]> {
  // A clip whose player or team you can't see (blocked, say) comes back with neither: skip it.
  const data = raw?.filter((p) => p.athlete || p.team) ?? null;
  if (error || !data) return [];

  const paths = data.map((p) => p.video_path as string);
  // Previews are signed separately so a missing preview can never affect the video.
  // One storage call for the quick-start copy, the original and the preview image of every clip.
  const [signed, mine] = await Promise.all([signMany(paths.flatMap((v) => [fastPathFor(v), v, posterPathFor(v)])), myMarks(userId, data)]);
  const urls = new Map(paths.map((v) => [v, signed.get(fastPathFor(v)) ?? signed.get(v)] as const).filter((e): e is readonly [string, string] => !!e[1]));
  const posters = new Map(paths.map((v) => [v, signed.get(posterPathFor(v))] as const).filter((e): e is readonly [string, string] => !!e[1]));

   
  return data.map((p: any) => ({
    id: p.id,
    caption: p.caption,
    visibility: p.visibility,
    created_at: p.created_at,
    video_path: p.video_path,
    video_url: urls.get(p.video_path) ?? null,
    poster_url: posters.get(p.video_path) ?? null,
    edits: sanitizeEdits({ trimStart: p.trim_start, trimEnd: p.trim_end, speed: p.speed, look: p.look, labelText: p.label_text, labelPos: p.label_pos }),
    athlete: p.athlete ?? null,
    team: p.team ?? null,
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

/** Name, route and age-group badge of who a clip is about: its player, or its team for a team clip. */
export function clipSubject(c: Pick<Clip, "athlete" | "team">) {
  if (c.athlete) return { isTeam: false, name: `${c.athlete.first_name} ${c.athlete.last_initial}.`, route: `/athlete/${c.athlete.id}`, birthYear: c.athlete.birth_year, ownerId: c.athlete.owner_id };
  const t = c.team;
  return { isTeam: true, name: t ? `${t.club_name} ${t.team_name}` : "Team", route: t ? `/team/${t.id}` : "/teams", birthYear: t?.birth_year ?? 0, ownerId: t?.coach_id ?? "" };
}
