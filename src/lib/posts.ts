import type { SupabaseClient } from "@supabase/supabase-js";
import { serviceClient } from "@/lib/supabase/server";
import { moderateClip } from "@/lib/moderation";

export type NewPost = {
  athleteId: string;
  videoPath: string;
  caption: string;
  visibility: "public" | "private";
  frames: string[];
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
  const [{ data: athlete }, { data: profile }] = await Promise.all([
    supabase.from("athletes").select("id").eq("id", p.athleteId).eq("owner_id", userId).maybeSingle(),
    supabase.from("profiles").select("banned, terms_accepted_at").eq("id", userId).maybeSingle(),
  ]);
  if (!athlete) return { error: "You can only post for your own player." };
  if (!profile || profile.banned || !profile.terms_accepted_at) return { error: "Your account can't post right now." };
  if (!p.frames?.length) return { error: "Missing video preview frames." };

  const verdict = await moderateClip({ caption: p.caption, frames: p.frames });
  if (!verdict.allowed) {
    await discard();
    return { error: verdict.reason || "This clip doesn't meet our community guidelines." };
  }

  const { error } = await admin.from("posts").insert({
    athlete_id: p.athleteId,
    author_id: userId,
    video_path: p.videoPath,
    caption: p.caption.slice(0, 500) || null,
    visibility: p.visibility === "private" ? "private" : "public",
  });
  if (error) {
    await discard();
    return { error: error.code === "P0001" ? error.message : "Couldn't save your clip." };
  }
  return {};
}
