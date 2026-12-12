import type { SupabaseClient } from "@supabase/supabase-js";
import { serviceClient } from "@/lib/supabase/server";
import { moderateClip } from "@/lib/moderation";
import { sanitizeEdits, type ClipEdits } from "@/lib/edits";

export type NewPost = {
  athleteId: string;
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
  const [{ data: athlete }, { data: profile }] = await Promise.all([
    supabase.from("athletes").select("id").eq("id", p.athleteId).eq("owner_id", userId).maybeSingle(),
    supabase.from("profiles").select("banned, terms_accepted_at").eq("id", userId).maybeSingle(),
  ]);
  if (!athlete) return { error: "You can only post for your own player." };
  if (!profile || profile.banned || !profile.terms_accepted_at) return { error: "Your account can't post right now." };
  if (!p.frames?.length) return { error: "Missing video preview frames." };

  const edits = sanitizeEdits(p.edits);
  const verdict = await moderateClip({ caption: [p.caption, edits.labelText && `On-screen label: ${edits.labelText}`].filter(Boolean).join("\n"), frames: p.frames });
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
    trim_start: edits.trimStart ?? null,
    trim_end: edits.trimEnd ?? null,
    speed: edits.speed,
    look: edits.look,
    label_text: edits.labelText ?? null,
    label_pos: edits.labelPos,
    challenge_id: p.challengeId || null,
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
  return {};
}
