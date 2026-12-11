"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getSessionProfile } from "@/lib/supabase/server";

function str(fd: FormData, k: string) {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
}
function list(fd: FormData, k: string) {
  return fd.getAll(k).filter((v): v is string => typeof v === "string" && v.length > 0);
}

async function requireUser() {
  const ctx = await getSessionProfile();
  if (!ctx.user) redirect("/login");
  return ctx as typeof ctx & { user: NonNullable<typeof ctx.user> };
}

// ---------- onboarding ----------
export async function createProfile(fd: FormData) {
  const { supabase, user } = await requireUser();
  const role = str(fd, "role");
  if (!["parent", "player", "coach"].includes(role)) throw new Error("Pick a role");

  if (role === "player") {
    // Under-13s can't hold their own account (COPPA). Parent signs up instead.
    const dob = new Date(str(fd, "dob"));
    if (isNaN(dob.getTime())) throw new Error("Enter your date of birth");
    const thirteen = new Date(dob);
    thirteen.setFullYear(dob.getFullYear() + 13);
    if (thirteen > new Date()) redirect("/onboarding?under13=1");
  }

  const { error } = await supabase.from("profiles").insert({
    id: user.id,
    role,
    display_name: str(fd, "display_name"),
    town: str(fd, "town") || null,
  });
  if (error) throw new Error(error.message);
  redirect(role === "coach" ? "/teams/new" : "/athletes/new");
}

// ---------- athletes ----------
export async function createAthlete(fd: FormData) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("athletes")
    .insert({
      owner_id: user.id,
      first_name: str(fd, "first_name"),
      last_initial: str(fd, "last_initial").slice(0, 1).toUpperCase(),
      birth_year: Number(str(fd, "birth_year")),
      gender: str(fd, "gender"),
      positions: list(fd, "positions"),
      level: str(fd, "level"),
      town: str(fd, "town") || null,
      bio: str(fd, "bio") || null,
      looking_for_team: fd.get("looking_for_team") === "on",
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  redirect(`/athletes/${data.id}`);
}

export async function updateAthleteSettings(athleteId: string, patch: { looking_for_team?: boolean; comments_enabled?: boolean }) {
  const { supabase } = await requireUser();
  await supabase.from("athletes").update(patch).eq("id", athleteId);
  revalidatePath(`/athletes/${athleteId}`);
}

export async function toggleFollow(athleteId: string, follow: boolean) {
  const { supabase, user } = await requireUser();
  if (follow) await supabase.from("follows").insert({ follower_id: user.id, athlete_id: athleteId });
  else await supabase.from("follows").delete().eq("follower_id", user.id).eq("athlete_id", athleteId);
  revalidatePath(`/athletes/${athleteId}`);
}

// ---------- clips ----------
export async function createPost(input: { athleteId: string; videoPath: string; caption: string; visibility: "public" | "private" }) {
  const { supabase, user } = await requireUser();
  if (!input.videoPath.startsWith(`${user.id}/`)) throw new Error("Bad upload path");
  const { error } = await supabase.from("posts").insert({
    athlete_id: input.athleteId,
    author_id: user.id,
    video_path: input.videoPath,
    caption: input.caption.slice(0, 500) || null,
    visibility: input.visibility,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/");
  return { ok: true };
}

export async function setPostVisibility(postId: string, visibility: "public" | "private") {
  const { supabase } = await requireUser();
  await supabase.from("posts").update({ visibility }).eq("id", postId);
  revalidatePath("/");
}

export async function deletePost(postId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("posts").select("video_path").eq("id", postId).maybeSingle();
  await supabase.from("posts").delete().eq("id", postId);
  if (data?.video_path) await supabase.storage.from("clips").remove([data.video_path]);
  revalidatePath("/");
}

export async function toggleLike(postId: string, like: boolean) {
  const { supabase, user } = await requireUser();
  if (like) await supabase.from("likes").insert({ post_id: postId, user_id: user.id });
  else await supabase.from("likes").delete().eq("post_id", postId).eq("user_id", user.id);
}

export async function addComment(postId: string, body: string) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("comments").insert({ post_id: postId, user_id: user.id, body: body.slice(0, 300) });
  if (error) throw new Error("Comments are turned off for this player.");
}

export async function deleteComment(commentId: string) {
  const { supabase } = await requireUser();
  await supabase.from("comments").delete().eq("id", commentId);
}

export async function report(target: { postId?: string; commentId?: string }, reason: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("reports").insert({
    post_id: target.postId ?? null,
    comment_id: target.commentId ?? null,
    reporter_id: user.id,
    reason: reason.slice(0, 500) || "No reason given",
  });
}

// ---------- teams ----------
export async function createTeam(fd: FormData) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("teams")
    .insert({
      coach_id: user.id,
      club_name: str(fd, "club_name"),
      team_name: str(fd, "team_name"),
      birth_year: Number(str(fd, "birth_year")),
      gender: str(fd, "gender"),
      level: str(fd, "level"),
      league: str(fd, "league") || null,
      town: str(fd, "town"),
      practice_schedule: str(fd, "practice_schedule") || null,
      annual_cost: str(fd, "annual_cost") || null,
      description: str(fd, "description") || null,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  redirect(`/teams/${data.id}`);
}

export async function createOpening(teamId: string, fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("openings").insert({
    team_id: teamId,
    kind: str(fd, "kind") || "roster",
    positions: list(fd, "positions"),
    details: str(fd, "details") || null,
    event_date: str(fd, "event_date") || null,
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/teams/${teamId}`);
}

export async function closeOpening(openingId: string, teamId: string) {
  const { supabase } = await requireUser();
  await supabase.from("openings").update({ is_open: false }).eq("id", openingId);
  revalidatePath(`/teams/${teamId}`);
}

export async function sendInterest(openingId: string, teamId: string, fd: FormData) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("interests").insert({
    opening_id: openingId,
    athlete_id: str(fd, "athlete_id"),
    sender_id: user.id,
    note: str(fd, "note") || null,
  });
  if (error && !error.message.includes("duplicate")) throw new Error(error.message);
  revalidatePath(`/teams/${teamId}`);
}

export async function replyInterest(interestId: string, teamId: string, fd: FormData) {
  const { supabase } = await requireUser();
  await supabase
    .from("interests")
    .update({ status: str(fd, "status"), coach_reply: str(fd, "coach_reply") || null })
    .eq("id", interestId);
  revalidatePath(`/teams/${teamId}`);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
