"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient, deleteAccount, fastPathFor, getSessionProfile, serviceClient } from "@/lib/supabase/server";
import { requestFastVersion } from "@/lib/fastVideoRequest";
import { createModeratedPost, type NewPost } from "@/lib/posts";
import { isInviteCode, JOIN_COOKIE } from "@/lib/teamInvite";
import { track } from "@/lib/analytics";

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
  if (fd.get("accept_terms") !== "on") redirect("/onboarding?terms=1");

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
    terms_accepted_at: new Date().toISOString(),
  });
  if (error) redirect(`/onboarding?error=${encodeURIComponent(error.message)}`);
  track(user.id, "account_created", { role, from_invite: isInviteCode((await cookies()).get(JOIN_COOKIE)?.value) });
  redirect(role === "coach" ? "/teams/new" : "/athletes/new");
}

// ---------- athletes ----------
/** Graduation year, sent only when set or being cleared (so forms work before migration 0012). */
function gradYear(fd: FormData): { grad_year?: number | null } {
  const v = str(fd, "grad_year"), prev = str(fd, "grad_year_prev");
  if (v) return { grad_year: Number(v) };
  return prev ? { grad_year: null } : {};
}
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
      ...gradYear(fd),
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  track(user.id, "player_card_created");
  // Came from a coach's invite link: go back to it to finish joining the team.
  const pending = (await cookies()).get(JOIN_COOKIE)?.value;
  if (isInviteCode(pending)) redirect(`/join/${pending}`);
  redirect(`/athletes/${data.id}`);
}

export async function updateAthleteSettings(athleteId: string, patch: { looking_for_team?: boolean; comments_enabled?: boolean }) {
  const { supabase } = await requireUser();
  await supabase.from("athletes").update(patch).eq("id", athleteId);
  revalidatePath(`/athletes/${athleteId}`);
}

export async function toggleFollow(athleteId: string, follow: boolean) {
  const { supabase, user } = await requireUser();
  if (follow) {
    await supabase.from("follows").insert({ follower_id: user.id, athlete_id: athleteId });
    track(user.id, "player_followed", { where: "profile" });
  }
  else await supabase.from("follows").delete().eq("follower_id", user.id).eq("athlete_id", athleteId);
  revalidatePath(`/athletes/${athleteId}`);
}

// ---------- clips ----------
export async function createPost(input: NewPost): Promise<{ error?: string }> {
  const { supabase, user } = await requireUser();
  const res = await createModeratedPost(supabase, user.id, input);
  if (!res.error) revalidatePath("/");
  track(user.id, res.error ? "clip_rejected" : "clip_posted", { app: "web", visibility: input.visibility, in_challenge: !!input.challengeId });
  return res;
}

export async function setPostVisibility(postId: string, visibility: "public" | "private") {
  const { supabase, user } = await requireUser();
  if (visibility === "public") {
    // A coach who isn't verified yet keeps team clips private (matches what posting does).
    const { data: post } = await supabase.from("posts").select("author_id, athlete_id").eq("id", postId).maybeSingle();
    if (post && !post.athlete_id && post.author_id === user.id) {
      const { data: me } = await supabase.from("profiles").select("coach_verified").eq("id", user.id).maybeSingle();
      if (!me?.coach_verified) return;
    }
  }
  await supabase.from("posts").update({ visibility }).eq("id", postId);
  revalidatePath("/");
}

export async function deletePost(postId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("posts").select("video_path").eq("id", postId).maybeSingle();
  await supabase.from("posts").delete().eq("id", postId);
  if (data?.video_path) await supabase.storage.from("clips").remove([data.video_path, `${data.video_path}.poster.jpg`, fastPathFor(data.video_path)]);
  revalidatePath("/");
}

export async function toggleLike(postId: string, like: boolean) {
  const { supabase, user } = await requireUser();
  if (like) {
    await supabase.from("likes").insert({ post_id: postId, user_id: user.id });
    track(user.id, "clip_liked");
  }
  else await supabase.from("likes").delete().eq("post_id", postId).eq("user_id", user.id);
}

/** A family answers a clip a coach sent: add it to the player's card (public or private) or decline. */
export async function respondToClipOffer(offerId: string, accept: boolean, visibility: "public" | "private"): Promise<{ error?: string; postId?: string }> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.rpc("respond_clip_offer", { offer: offerId, accept, vis: visibility === "private" ? "private" : "public" });
  if (error) return { error: error.code === "P0001" ? error.message : error.code === "PGRST202" ? "Clip requests need a database update (migration 0024)." : "Couldn't answer that request. Try again." };
  track(user.id, accept ? "clip_offer_approved" : "clip_offer_declined");
  revalidatePath("/");
  return { postId: (data as string | null) ?? undefined };
}

/** Heart a comment (or take the heart back). */
export async function toggleCommentLike(commentId: string, like: boolean): Promise<{ error?: string }> {
  const { supabase, user } = await requireUser();
  const { error } = like
    ? await supabase.from("comment_likes").upsert({ comment_id: commentId, user_id: user.id }, { onConflict: "comment_id,user_id", ignoreDuplicates: true })
    : await supabase.from("comment_likes").delete().eq("comment_id", commentId).eq("user_id", user.id);
  if (error) return { error: error.code === "42P01" ? "Liking comments needs a database update (migration 0023)." : "Couldn't like that comment." };
  return {};
}

/** Bookmark a clip into your private Saved list (or take it out). */
export async function toggleSave(postId: string, save: boolean): Promise<{ error?: string }> {
  const { supabase, user } = await requireUser();
  const { error } = save
    ? await supabase.from("saved_clips").upsert({ post_id: postId, user_id: user.id }, { onConflict: "user_id,post_id", ignoreDuplicates: true })
    : await supabase.from("saved_clips").delete().eq("post_id", postId).eq("user_id", user.id);
  if (error) return { error: error.code === "42P01" ? "Saving clips needs a database update (migration 0017)." : "Couldn't save this clip." };
  if (save) track(user.id, "clip_saved");
  return {};
}

/** Follow from the clip feed. Unlike toggleFollow it doesn't refresh the page, so the feed keeps its place. */
export async function followFromClip(athleteId: string, follow: boolean): Promise<{ error?: string }> {
  const { supabase, user } = await requireUser();
  const { error } = follow
    ? await supabase.from("follows").upsert({ follower_id: user.id, athlete_id: athleteId }, { onConflict: "follower_id,athlete_id", ignoreDuplicates: true })
    : await supabase.from("follows").delete().eq("follower_id", user.id).eq("athlete_id", athleteId);
  if (!error && follow) track(user.id, "player_followed", { where: "clip" });
  return error ? { error: "Couldn't follow right now." } : {};
}

export async function addComment(postId: string, body: string): Promise<{ error?: string }> {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("comments").insert({ post_id: postId, user_id: user.id, body: body.slice(0, 300) });
  if (error) return { error: error.code === "P0001" ? error.message : "You can't comment on this clip." };
  track(user.id, "comment_posted");
  return {};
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

// ---------- messages ----------
export async function startConversation(_prev: { error?: string } | undefined, fd: FormData): Promise<{ error?: string }> {
  const { supabase, user, profile } = await requireUser();
  const to = str(fd, "to");
  const body = String(fd.get("body") ?? "").trim();
  if (!body) return { error: "Write a message first." };
  const { data, error } = await supabase.rpc("start_conversation", {
    other: to,
    body: body.slice(0, 2000),
    p_athlete: str(fd, "athlete") || null,
    p_team: str(fd, "team") || null,
  });
  if (error) return { error: error.message };
  track(user.id, "chat_started", { role: profile?.role ?? null, about_player: !!str(fd, "athlete"), about_team: !!str(fd, "team") });
  revalidatePath("/messages");
  redirect(`/messages/${data}`);
}

export async function respondToRequest(conversationId: string, accept: boolean) {
  const { supabase } = await requireUser();
  await supabase.rpc("respond_to_request", { conv: conversationId, accept });
  revalidatePath("/", "layout");
  if (!accept) redirect("/messages?tab=requests");
}

export async function reportMessage(messageId: number, reason: string) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("reports").insert({ message_id: messageId, reporter_id: user.id, reason: reason.slice(0, 500) || "No reason given" });
  return { error: error?.message };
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
      club_id: str(fd, "club_id") || null,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  track(user.id, "team_created", { level: str(fd, "level") });
  redirect(`/teams/${data.id}?new=1`);
}

export async function createOpening(teamId: string, fd: FormData) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("openings").insert({
    team_id: teamId,
    kind: str(fd, "kind") || "roster",
    positions: list(fd, "positions"),
    details: str(fd, "details") || null,
    event_date: str(fd, "event_date") || null,
    event_time: str(fd, "event_time") || null,
    location: str(fd, "location") || null,
  });
  if (error) throw new Error(error.message);
  track(user.id, "opening_posted", { kind: str(fd, "kind") || "roster" });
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
  if (!error) track(user.id, "interest_sent");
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

// ---------- activity ----------
export async function markActivityRead() {
  const { supabase, user } = await requireUser();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  revalidatePath("/", "layout");
}

// ---------- blocking ----------
export async function blockUser(userId: string) {
  const { supabase, user } = await requireUser();
  if (userId === user.id) return;
  // look up their players BEFORE blocking (afterwards RLS hides them), to drop follows
  const { data: theirs } = await supabase.from("athletes").select("id").eq("owner_id", userId);
  await supabase.from("blocks").insert({ blocker_id: user.id, blocked_id: userId });
  if (theirs?.length) await supabase.from("follows").delete().eq("follower_id", user.id).in("athlete_id", theirs.map((a) => a.id));
  revalidatePath("/", "layout");
}

export async function unblockUser(userId: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("blocks").delete().eq("blocker_id", user.id).eq("blocked_id", userId);
  revalidatePath("/me");
}

// ---------- account ----------
export async function setEmailNotifications(on: boolean) {
  const { supabase, user } = await requireUser();
  await supabase.from("profiles").update({ email_notifications: on }).eq("id", user.id);
  revalidatePath("/me");
}

export async function deleteMyAccount(fd: FormData) {
  const { supabase, user } = await requireUser();
  if (str(fd, "confirm").toUpperCase() !== "DELETE") redirect("/me?confirm=1");
  await deleteAccount(user.id);
  await supabase.auth.signOut();
  redirect("/?deleted=1");
}

// ---------- admin moderation ----------
async function requireAdmin() {
  const ctx = await requireUser();
  if (!ctx.profile?.is_admin) redirect("/");
  return ctx;
}

/**
 * Makes the quick-start copy for one older clip that doesn't have one yet (newest first).
 * The admin page calls this repeatedly until nothing is left.
 */
export async function adminSpeedUpOldClips(skip: string[] = []): Promise<{ done?: string; failed?: string; remaining: number; error?: string }> {
  await requireAdmin();
  const admin = serviceClient();
  const { data: posts, error } = await admin.from("posts").select("id, video_path, trim_end").order("created_at", { ascending: false }).limit(1000);
  if (error) return { remaining: 0, error: error.message };
  const all = (posts ?? []).filter((p) => p.video_path && !skip.includes(p.id));
  const have = new Set<string>();
  for (let i = 0; i < all.length; i += 200) {
    const chunk = all.slice(i, i + 200);
    const { data } = await admin.storage.from("clips").createSignedUrls(chunk.map((p) => fastPathFor(p.video_path)), 60);
    data?.forEach((d) => { if (d.path && d.signedUrl && !d.error) have.add(d.path); });
  }
  const todo = all.filter((p) => !have.has(fastPathFor(p.video_path)));
  if (todo.length === 0) return { remaining: 0 };
  const next = todo[0];
  const r = await requestFastVersion(next.video_path, next.trim_end, true);
  if (!r.ok) {
    console.error("quick-start copy failed", next.video_path, r.error);
    if (/HOOK_SECRET|unauthorized|401/.test(r.error ?? "")) return { remaining: todo.length, error: `The converter isn't reachable: ${r.error}` };
  }
  return r.ok ? { done: next.id, remaining: todo.length - 1 } : { failed: next.id, remaining: todo.length - 1 };
}

export async function adminResolveReport(reportId: string) {
  const { supabase } = await requireAdmin();
  await supabase.from("reports").update({ resolved: true }).eq("id", reportId);
  revalidatePath("/admin");
}

export async function adminSetPostHidden(postId: string, hidden: boolean) {
  const { supabase } = await requireAdmin();
  await supabase.from("posts").update({ hidden }).eq("id", postId);
  if (!hidden) await supabase.from("reports").update({ resolved: true }).eq("post_id", postId);
  revalidatePath("/admin");
}

export async function adminDeletePost(postId: string) {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("posts").select("video_path").eq("id", postId).maybeSingle();
  await supabase.from("posts").delete().eq("id", postId);
  if (data?.video_path) {
    const { serviceClient } = await import("@/lib/supabase/server");
    await serviceClient().storage.from("clips").remove([data.video_path, `${data.video_path}.poster.jpg`, fastPathFor(data.video_path)]);
  }
  revalidatePath("/admin");
}

export async function adminDeleteComment(commentId: string) {
  const { supabase } = await requireAdmin();
  await supabase.from("comments").delete().eq("id", commentId);
  revalidatePath("/admin");
}

export async function adminBan(userId: string, ban: boolean) {
  const { supabase } = await requireAdmin();
  await supabase.rpc("admin_ban_user", { target: userId, ban });
  revalidatePath("/admin");
}

export async function adminVerifyCoach(userId: string, verified: boolean) {
  const { supabase } = await requireAdmin();
  await supabase.from("profiles").update({ coach_verified: verified }).eq("id", userId);
  revalidatePath("/admin");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// ================= Round B =================
function errMsg(error: { code?: string; message?: string } | null, fallback: string) {
  if (!error) return undefined;
  return error.code === "P0001" ? error.message : fallback;
}

// ---------- résumé + pinned clip ----------
export async function addHistory(athleteId: string, fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("athlete_history").insert({
    athlete_id: athleteId,
    season: str(fd, "season"),
    team_name: str(fd, "team_name"),
    club: str(fd, "club") || null,
    level: str(fd, "level") || null,
    honors: str(fd, "honors") || null,
  });
  if (error) redirect(`/athletes/${athleteId}?error=${encodeURIComponent(errMsg(error, "Couldn't add that season.")!)}`);
  revalidatePath(`/athletes/${athleteId}`);
}
export async function deleteHistory(athleteId: string, id: string) {
  const { supabase } = await requireUser();
  await supabase.from("athlete_history").delete().eq("id", id);
  revalidatePath(`/athletes/${athleteId}`);
}
export async function pinPost(athleteId: string, postId: string | null) {
  const { supabase } = await requireUser();
  await supabase.from("athletes").update({ featured_post_id: postId }).eq("id", athleteId);
  revalidatePath(`/athletes/${athleteId}`);
}

// ---------- shortlist + endorsements ----------
export async function toggleShortlist(athleteId: string, on: boolean, note?: string) {
  const { supabase, user } = await requireUser();
  if (on) await supabase.from("shortlists").upsert({ coach_id: user.id, athlete_id: athleteId, note: note?.slice(0, 300) || null });
  else await supabase.from("shortlists").delete().eq("coach_id", user.id).eq("athlete_id", athleteId);
  revalidatePath(`/athletes/${athleteId}`);
  revalidatePath("/shortlist");
}
export async function setEndorsement(athleteId: string, skill: string, on: boolean) {
  const { supabase, user } = await requireUser();
  if (on) await supabase.from("endorsements").insert({ athlete_id: athleteId, coach_id: user.id, skill });
  else await supabase.from("endorsements").delete().eq("athlete_id", athleteId).eq("coach_id", user.id).eq("skill", skill);
  revalidatePath(`/athletes/${athleteId}`);
}

// ---------- editing ----------
export async function updateAthlete(athleteId: string, fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("athletes").update({
    first_name: str(fd, "first_name"),
    last_initial: str(fd, "last_initial").slice(0, 1).toUpperCase(),
    birth_year: Number(str(fd, "birth_year")),
    gender: str(fd, "gender"),
    positions: list(fd, "positions"),
    level: str(fd, "level"),
    town: str(fd, "town") || null,
    bio: str(fd, "bio") || null,
    looking_for_team: fd.get("looking_for_team") === "on",
    ...gradYear(fd),
  }).eq("id", athleteId);
  if (error) redirect(`/athletes/${athleteId}/edit?error=${encodeURIComponent(errMsg(error, "Couldn't save changes.")!)}`);
  revalidatePath(`/athletes/${athleteId}`);
  redirect(`/athletes/${athleteId}`);
}
export async function updateTeam(teamId: string, fd: FormData) {
  const { supabase } = await requireUser();
  const club = str(fd, "club_id");
  const { error } = await supabase.from("teams").update({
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
    club_id: club || null,
  }).eq("id", teamId);
  if (error) redirect(`/teams/${teamId}/edit?error=${encodeURIComponent(errMsg(error, error.message)!)}`);
  revalidatePath(`/teams/${teamId}`);
  redirect(`/teams/${teamId}`);
}
export async function updatePost(postId: string, input: { caption: string; visibility: "public" | "private"; look: string; speed: number; labelText: string | null; labelPos: string }): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  const { sanitizeEdits } = await import("@/lib/edits");
  const e = sanitizeEdits({ look: input.look as never, speed: input.speed as never, labelText: input.labelText, labelPos: input.labelPos as never });
  const { error } = await supabase.from("posts").update({
    caption: input.caption.slice(0, 500) || null,
    visibility: input.visibility === "private" ? "private" : "public",
    look: e.look, speed: e.speed, label_text: e.labelText ?? null, label_pos: e.labelPos,
  }).eq("id", postId);
  if (error) return { error: errMsg(error, "Couldn't save changes.") };
  revalidatePath(`/clips/${postId}`);
  return {};
}
export async function updateProfile(fd: FormData) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("profiles").update({ display_name: str(fd, "display_name"), town: str(fd, "town") || null }).eq("id", user.id);
  if (error) redirect(`/me?error=${encodeURIComponent(errMsg(error, "Couldn't save your name.")!)}`);
  revalidatePath("/", "layout");
}

// ---------- clubs ----------
export async function createClub(fd: FormData) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("clubs").insert({
    owner_id: user.id, name: str(fd, "name"), town: str(fd, "town") || null,
    website: str(fd, "website") || null, description: str(fd, "description") || null,
  }).select("id").single();
  if (error) redirect(`/clubs/new?error=${encodeURIComponent(errMsg(error, "Couldn't create the club.")!)}`);
  redirect(`/clubs/${data!.id}`);
}
export async function updateClub(clubId: string, fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("clubs").update({
    name: str(fd, "name"), town: str(fd, "town") || null, website: str(fd, "website") || null, description: str(fd, "description") || null,
  }).eq("id", clubId);
  if (error) redirect(`/clubs/${clubId}/edit?error=${encodeURIComponent(errMsg(error, "Couldn't save changes.")!)}`);
  revalidatePath(`/clubs/${clubId}`);
  redirect(`/clubs/${clubId}`);
}
export async function uploadClubLogo(clubId: string, base64Jpeg: string): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  const { data: club } = await supabase.from("clubs").select("owner_id").eq("id", clubId).maybeSingle();
  const { user } = await requireUser();
  if (!club || club.owner_id !== user.id) return { error: "Only the club owner can change the logo." };
  if (base64Jpeg.length > 900_000) return { error: "That image is too large." };
  const { moderateClip } = await import("@/lib/moderation");
  const verdict = await moderateClip({ caption: "Club logo", frames: [base64Jpeg] });
  if (!verdict.allowed) return { error: verdict.reason || "That logo can't be used." };
  const { serviceClient } = await import("@/lib/supabase/server");
  const path = `${clubId}/${Date.now()}.jpg`;
  const admin = serviceClient();
  const { error } = await admin.storage.from("logos").upload(path, Buffer.from(base64Jpeg, "base64"), { contentType: "image/jpeg", upsert: true });
  if (error) return { error: "Upload failed." };
  const url = admin.storage.from("logos").getPublicUrl(path).data.publicUrl;
  await supabase.from("clubs").update({ logo_url: url }).eq("id", clubId);
  revalidatePath(`/clubs/${clubId}`);
  return {};
}
export async function toggleClubFollow(clubId: string, on: boolean) {
  const { supabase, user } = await requireUser();
  if (on) await supabase.from("club_follows").insert({ user_id: user.id, club_id: clubId });
  else await supabase.from("club_follows").delete().eq("user_id", user.id).eq("club_id", clubId);
  revalidatePath(`/clubs/${clubId}`);
}
export async function requestClubJoin(clubId: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("club_members").insert({ club_id: clubId, user_id: user.id });
  revalidatePath(`/clubs/${clubId}`);
}
export async function setClubMember(clubId: string, userId: string, approve: boolean) {
  const { supabase } = await requireUser();
  if (approve) await supabase.from("club_members").update({ status: "active" }).eq("club_id", clubId).eq("user_id", userId);
  else await supabase.from("club_members").delete().eq("club_id", clubId).eq("user_id", userId);
  revalidatePath(`/clubs/${clubId}`);
}
export async function postClubAnnouncement(clubId: string, fd: FormData) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("club_posts").insert({ club_id: clubId, author_id: user.id, body: str(fd, "body") });
  if (error) redirect(`/clubs/${clubId}?error=${encodeURIComponent(errMsg(error, "Couldn't post that.")!)}`);
  revalidatePath(`/clubs/${clubId}`);
}
export async function deleteClubAnnouncement(clubId: string, id: string) {
  const { supabase } = await requireUser();
  await supabase.from("club_posts").delete().eq("id", id);
  revalidatePath(`/clubs/${clubId}`);
}

// ---------- tryout RSVPs ----------
export async function toggleRsvp(openingId: string, teamId: string, athleteId: string, on: boolean) {
  const { supabase, user } = await requireUser();
  if (on) await supabase.from("rsvps").insert({ opening_id: openingId, athlete_id: athleteId, sender_id: user.id });
  else await supabase.from("rsvps").delete().eq("opening_id", openingId).eq("athlete_id", athleteId);
  revalidatePath(`/teams/${teamId}`);
}

// ---------- challenges (admin) ----------
export async function createChallenge(fd: FormData) {
  const { supabase } = await requireAdmin();
  await supabase.from("challenges").insert({
    title: str(fd, "title"), description: str(fd, "description") || null, starts_on: str(fd, "starts_on"), ends_on: str(fd, "ends_on"),
  });
  revalidatePath("/admin");
  revalidatePath("/challenges");
}

// ---------- college recruiting (migration 0012) ----------
const dbMsg = (e: { message: string }) => e.message.replace(/^.*?: /, "");

export async function requestCollegeStatus(fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("request_college_status", {
    school: str(fd, "college_school"), division: str(fd, "college_division"), staff_url: str(fd, "college_staff_url"),
  });
  if (error) redirect(`/me?err=${encodeURIComponent(dbMsg(error))}#college`);
  revalidatePath("/me");
  redirect("/me?msg=college#college");
}

export async function linkParent(fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("link_parent", { parent_email: str(fd, "parent_email") });
  if (error) redirect(`/me?err=${encodeURIComponent(dbMsg(error))}#parent`);
  revalidatePath("/me");
  redirect("/me?msg=linked#parent");
}

export async function respondGuardianLink(playerId: string, accept: boolean) {
  const { supabase } = await requireUser();
  await supabase.rpc("respond_guardian_link", { player: playerId, accept });
  revalidatePath("/me");
}

export async function removeGuardianLink(otherId: string | null) {
  const { supabase } = await requireUser();
  await supabase.rpc("remove_guardian_link", { other: otherId });
  revalidatePath("/me");
}

/** Approving a college coach also gives them the regular verified badge. */
export async function adminVerifyCollege(userId: string, verified: boolean) {
  const { supabase } = await requireAdmin();
  await supabase.from("profiles").update(verified ? { college_verified: true, coach_verified: true } : { college_verified: false }).eq("id", userId);
  revalidatePath("/admin");
}

// ---------- team rosters (migration 0019) ----------
const missing0019 = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42883" || e.code === "PGRST202" || e.code === "42P01" || /function .* does not exist|schema cache/i.test(e.message ?? ""));
const UPDATE_DB = "Teams need a database update first (migration 0019).";

export async function joinTeam(code: string, athleteIds: string[]): Promise<{ error?: string; teamId?: string }> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.rpc("join_team", { p_code: code, p_athletes: athleteIds });
  if (error) return { error: missing0019(error) ? UPDATE_DB : error.code === "P0001" ? error.message : "Couldn't join the team. Try again." };
  track(user.id, "team_joined", { players: athleteIds.length });
  (await cookies()).delete(JOIN_COOKIE);
  revalidatePath(`/teams/${data}`);
  return { teamId: data as string };
}

export async function leaveOrRemove(teamId: string, athleteId: string): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("team_players").delete().eq("team_id", teamId).eq("athlete_id", athleteId).select("athlete_id");
  if (error) return { error: missing0019(error) ? UPDATE_DB : "Couldn't update the roster." };
  if (!data?.length) return { error: "You can't change that." };
  revalidatePath(`/teams/${teamId}`);
  return {};
}

export async function resetTeamInvite(teamId: string): Promise<{ error?: string; code?: string }> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("reset_team_invite", { t: teamId });
  if (error) return { error: missing0019(error) ? UPDATE_DB : error.code === "P0001" ? error.message : "Couldn't reset the link." };
  revalidatePath(`/teams/${teamId}`);
  return { code: data as string };
}

export async function postTeamUpdate(teamId: string, body: string): Promise<{ error?: string }> {
  const { supabase, user } = await requireUser();
  const text = body.trim().slice(0, 1000);
  if (!text) return { error: "Write something first." };
  const { error } = await supabase.from("team_posts").insert({ team_id: teamId, author_id: user.id, body: text });
  if (error) return { error: missing0019(error) ? UPDATE_DB : error.code === "P0001" ? error.message : error.code === "42501" ? "Only the team's coach can post updates." : "Couldn't post the update." };
  track(user.id, "team_update_posted");
  revalidatePath(`/teams/${teamId}`);
  return {};
}

export async function deleteTeamUpdate(postId: string, teamId: string) {
  const { supabase } = await requireUser();
  await supabase.from("team_posts").delete().eq("id", postId);
  revalidatePath(`/teams/${teamId}`);
}

// ---------- push notifications on this device (migration 0020) ----------
export async function pushPublicKey(): Promise<string | null> {
  await requireUser();
  const { vapidKeys } = await import("@/lib/webPush");
  try { return (await vapidKeys()).publicKey; } catch { return null; }
}

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent: string): Promise<{ error?: string }> {
  const { supabase, user } = await requireUser();
  if (!sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) return { error: "This browser didn't give a push address." };
  // The push address is a long secret only this browser knows, so whoever sends it owns this device
  // now (e.g. a shared family iPad where someone else signed in): move it to them.
  void supabase;
  const { error } = await serviceClient().from("web_push_subscriptions").upsert(
    { endpoint: sub.endpoint, user_id: user.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth, user_agent: userAgent.slice(0, 300) },
    { onConflict: "endpoint" },
  );
  if (error) return { error: error.code === "42P01" ? "Notifications need a database update (migration 0020)." : "Couldn't turn on notifications." };
  track(user.id, "push_turned_on");
  return {};
}

export async function removePushSubscription(endpoint: string) {
  const { supabase } = await requireUser();
  await supabase.from("web_push_subscriptions").delete().eq("endpoint", endpoint);
}

export async function setClipAlerts(on: boolean) {
  const { supabase, user } = await requireUser();
  await supabase.from("profiles").update({ clip_alerts: on }).eq("id", user.id);
  revalidatePath("/me");
}
