import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { requestFastVersion } from "@/lib/fastVideoRequest";
import { posterPathFor, serviceClient } from "@/lib/supabase/server";
import { moderateClip } from "@/lib/moderation";
import { sanitizeEdits, type ClipEdits } from "@/lib/edits";

export type NewPost = {
  /** The player the clip is for. Empty for a team clip. */
  athleteId: string;
  /** Coaches: the team. Alone it makes a team clip; with sendTo it's a clip request to that player's family. */
  teamId?: string | null;
  /** Coaches: a player on the team's roster. The family approves before anything is posted. */
  sendTo?: string | null;
  videoPath: string;
  caption: string;
  visibility: "public" | "private";
  frames: string[];
  edits?: Partial<ClipEdits>;
  challengeId?: string | null;
};

/**
 * The ONLY way a clip gets created (the posts table has no client INSERT policy).
 * Checks ownership with the user's own RLS client, runs AI moderation, then inserts.
 * Rejected uploads have their video file deleted.
 */
export async function createModeratedPost(supabase: SupabaseClient, userId: string, p: NewPost): Promise<{ error?: string }> {
  const admin = serviceClient();
  const discard = () => admin.storage.from("clips").remove([p.videoPath]);

  if (!p.videoPath.startsWith(`${userId}/`)) return { error: "Bad upload path" };
  const coachMode = !!p.teamId;
  const [{ data: athlete }, { data: profile }, { data: team }] = await Promise.all([
    coachMode ? Promise.resolve({ data: null }) : supabase.from("athletes").select("id").eq("id", p.athleteId).eq("owner_id", userId).maybeSingle(),
    supabase.from("profiles").select("banned, terms_accepted_at, role, coach_verified").eq("id", userId).maybeSingle(),
    coachMode ? supabase.from("teams").select("id, coach_id").eq("id", p.teamId!).eq("coach_id", userId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!profile || profile.banned || !profile.terms_accepted_at) return { error: "Your account can't post right now." };
  if (coachMode) {
    if (!team) return { error: "You can only post for a team you coach." };
    if (p.sendTo) {
      const [{ data: onRoster }, { count }] = await Promise.all([
        admin.from("team_players").select("athlete_id").eq("team_id", p.teamId!).eq("athlete_id", p.sendTo).maybeSingle(),
        admin.from("clip_offers").select("id", { count: "exact", head: true }).eq("coach_id", userId).gte("created_at", new Date(Date.now() - 86400_000).toISOString()),
      ]);
      if (!onRoster) return { error: "That player isn't on this team's roster." };
      if ((count ?? 0) >= 30) return { error: "You've sent 30 clips today. Try again tomorrow." };
    }
  } else if (!athlete) return { error: "You can only post for your own player." };
  if (!p.frames?.length) return { error: "Missing video preview frames." };

  const edits = sanitizeEdits(p.edits);
  const verdict = await moderateClip({ caption: [p.caption, edits.labelText && `On-screen label: ${edits.labelText}`].filter(Boolean).join("\n"), frames: p.frames });
  if (!verdict.allowed) {
    await discard();
    return { error: verdict.reason || "This clip doesn't meet our community guidelines." };
  }

  // A clip request waits for the family; a team clip from a coach who isn't verified yet stays
  // private (only the coach and the team's families see it) until they're verified.
  const visibility = coachMode && !p.sendTo && !profile.coach_verified ? "private" : p.visibility === "private" ? "private" : "public";
  const { error } = p.sendTo ? await admin.from("clip_offers").insert({
    team_id: p.teamId,
    athlete_id: p.sendTo,
    coach_id: userId,
    video_path: p.videoPath,
    caption: p.caption.slice(0, 500) || null,
    trim_start: edits.trimStart ?? null,
    trim_end: edits.trimEnd ?? null,
    speed: edits.speed,
    look: edits.look,
    label_text: edits.labelText ?? null,
    label_pos: edits.labelPos,
  }) : await admin.from("posts").insert({
    athlete_id: coachMode ? null : p.athleteId,
    team_id: coachMode ? p.teamId : null,
    author_id: userId,
    video_path: p.videoPath,
    caption: p.caption.slice(0, 500) || null,
    visibility,
    trim_start: edits.trimStart ?? null,
    trim_end: edits.trimEnd ?? null,
    speed: edits.speed,
    look: edits.look,
    label_text: edits.labelText ?? null,
    label_pos: edits.labelPos,
    challenge_id: coachMode ? null : p.challengeId || null,
  });
  if (error) {
    await discard();
    console.error("post insert error", error);
    if (error.code === "P0001") return { error: error.message };
    if (error.code === "42703" || error.code === "42P01" || error.code === "PGRST204") {
      return { error: "Couldn't save your clip: the database needs an update. Run the newest migrations in Supabase (see APP_STORE.md)." };
    }
    return { error: `Couldn't save your clip (${error.code ?? "error"}: ${error.message.slice(0, 120)}).` };
  }
  await savePoster(admin, p.videoPath, p.frames);
  // Hand the clip to the converter for its small quick-start copy once the response has gone out,
  // so posting doesn't wait. Until the copy is ready (usually under a minute) the feed plays the original.
  after(async () => {
    const r = await requestFastVersion(p.videoPath, edits.trimEnd);
    if (!r.ok) console.error("quick-start copy not requested", p.videoPath, r.error);
  });
  return {};
}

/**
 * Saves the first moderated frame as the clip's preview image. Best effort: before migration 0009
 * the bucket rejects images, and the clip simply has no preview.
 */
async function savePoster(admin: SupabaseClient, videoPath: string, frames: string[]) {
  const frame = frames.find((f) => typeof f === "string" && f.length > 200 && f.length < 1_500_000);
  if (!frame) return;
  try {
    const { error } = await admin.storage.from("clips").upload(posterPathFor(videoPath), Buffer.from(frame, "base64"), { contentType: "image/jpeg", upsert: true });
    if (error) console.warn("poster not saved (run migration 0009?)", error.message);
  } catch (e) {
    console.warn("poster not saved", e);
  }
}
