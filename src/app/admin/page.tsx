import Submit from "@/components/Submit";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionProfile, signClipMedia } from "@/lib/supabase/server";
import { adminBan, adminDeleteComment, adminDeletePost, adminResolveReport, adminSetPostHidden, adminVerifyCoach, adminVerifyCollege, createChallenge } from "@/app/actions";
import { athleteName } from "@/lib/constants";
import SpeedUpClips from "@/components/SpeedUpClips";

export const dynamic = "force-dynamic";
// The "Speed up older clips" button converts one clip per call.
export const maxDuration = 300;

function hoursAgo(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 36e5);
}

export default async function AdminPage() {
  const { supabase, profile } = await getSessionProfile();
  if (!profile?.is_admin) redirect("/");

  const [{ data: reports }, { data: coaches }, { data: wanted }] = await Promise.all([
    supabase
      .from("reports")
      .select(`id, reason, created_at, post_id, comment_id,
        reporter:profiles!reports_reporter_id_fkey(display_name),
        post:posts(id, caption, video_path, hidden, author_id, athlete:athletes!posts_athlete_id_fkey(id, first_name, last_initial, owner_id)),
        comment:comments(id, body, user_id, author:profiles!comments_user_id_fkey(display_name)),
        team:teams(id, club_name, team_name, coach_id, description),
        athlete:athletes(id, first_name, last_initial, owner_id, bio)`)
      .eq("resolved", false)
      .order("created_at", { ascending: true })
      .limit(100),
    supabase.from("profiles").select("id, display_name, town, coach_verified, banned, created_at").eq("role", "coach").eq("coach_verified", false).order("created_at"),
    supabase.rpc("admin_top_club_requests"),
  ]);

  // College coach applications (migration 0012; empty before it runs).
  const { data: colleges } = await supabase.from("profiles")
    .select("id, display_name, college_school, college_division, college_staff_url, created_at")
    .not("college_school", "is", null).eq("college_verified", false).order("created_at");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rs = (reports ?? []) as any[];
  const urls = (await signClipMedia(rs.filter((r) => r.post?.video_path).map((r) => r.post.video_path))).videos;

  // Reported messages, with the conversation around them. Loaded separately so this page keeps
  // working before migration 0010 (moderators can only read chats that have a reported message).
  const { data: msgReports } = await supabase
    .from("reports")
    .select("id, message:messages(id, body, conversation_id, sender_id, created_at, sender:profiles(display_name))")
    .not("message_id", "is", null)
    .eq("resolved", false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const reportedMsg = new Map<string, any>((msgReports ?? []).map((r: any) => [r.id, r.message]));
  const convIds = [...new Set([...reportedMsg.values()].filter(Boolean).map((m) => m.conversation_id as string))];
  const { data: threads } = convIds.length
    ? await supabase.from("messages").select("id, conversation_id, body, sender_id, created_at, sender:profiles(display_name)").in("conversation_id", convIds).order("created_at")
    : { data: [] };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const excerpt = (m: any) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const all = ((threads ?? []) as any[]).filter((x) => x.conversation_id === m.conversation_id);
    const at = all.findIndex((x) => x.id === m.id);
    return all.slice(Math.max(0, at - 10), at + 3);
  };
  const overdue = rs.filter((r) => hoursAgo(r.created_at) >= 20).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="display-lg">Moderation</h1>
      <p className={`card text-sm ${overdue ? "bg-red-wash" : "bg-kit-wash"}`}>
        {rs.length} open report{rs.length === 1 ? "" : "s"}.{" "}
        {overdue ? `${overdue} are close to or past the 24-hour response target. Handle these first.` : "Everything is within the 24-hour target."}
      </p>

      {rs.map((r) => {
        const msg = reportedMsg.get(r.id);
        const ownerId: string | undefined = r.post?.athlete?.owner_id ?? r.post?.author_id ?? r.comment?.user_id ?? r.team?.coach_id ?? r.athlete?.owner_id ?? msg?.sender_id;
        const kind = r.post_id ? "Clip" : r.comment_id ? "Comment" : r.team_id ? "Team listing" : r.athlete ? "Player card" : msg ? "Message" : "Item";
        return (
          <div key={r.id} className="card space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="font-semibold">{kind} reported by {r.reporter?.display_name}</span>
              <span className="text-ink-soft">{hoursAgo(r.created_at)}h ago</span>
            </div>
            <p className="rounded bg-field p-2">“{r.reason}”</p>
            {r.post && (
              <>
                <p>
                  {r.post.athlete
                    ? <>Player: <Link className="underline" href={`/athletes/${r.post.athlete.id}`}>{athleteName(r.post.athlete)}</Link></>
                    : <>Team clip: <Link className="underline" href={`/clips/${r.post.id}`}>open clip</Link></>}
                  {r.post.hidden && <span className="chip ml-2 bg-yellow-wash">auto-hidden</span>}
                </p>
                {urls[r.post.video_path] && <video src={urls[r.post.video_path]} controls className="max-h-72 rounded bg-black" />}
                {r.post.caption && <p>Caption: {r.post.caption}</p>}
              </>
            )}
            {r.comment && <p>Comment by {r.comment.author?.display_name}: “{r.comment.body}”</p>}
            {r.team && <p>Team: <Link className="underline" href={`/teams/${r.team.id}`}>{r.team.club_name} · {r.team.team_name}</Link>{r.team.description ? ` · “${r.team.description.slice(0, 200)}”` : ""}</p>}
            {r.athlete && <p>Player card: <Link className="underline" href={`/athletes/${r.athlete.id}`}>{athleteName(r.athlete)}</Link>{r.athlete.bio ? ` · “${r.athlete.bio}”` : ""}</p>}
            {msg && (
              <div className="space-y-1 rounded bg-field p-2">
                <p className="text-xs font-semibold text-ink-soft">Conversation (reported message highlighted)</p>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {excerpt(msg).map((x: any) => (
                  <p key={x.id} className={x.id === msg.id ? "rounded bg-red-wash px-1.5 py-0.5 font-semibold" : ""}>
                    <span className="text-ink-soft">{x.sender?.display_name}:</span> {x.body}
                  </p>
                ))}
              </div>
            )}
            {!r.post && !r.comment && !r.team && !r.athlete && !msg && <p className="text-ink-soft">Content already deleted.</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              <form action={adminResolveReport.bind(null, r.id)}><Submit className="btn-ghost">Dismiss (no violation)</Submit></form>
              {r.post && (
                <form action={adminSetPostHidden.bind(null, r.post.id, !r.post.hidden)}>
                  <Submit className="btn-ghost">{r.post.hidden ? "Restore clip" : "Hide clip"}</Submit>
                </form>
              )}
              {r.post && <form action={adminDeletePost.bind(null, r.post.id)}><Submit className="btn-ghost text-red">Delete clip</Submit></form>}
              {r.comment && <form action={adminDeleteComment.bind(null, r.comment.id)}><Submit className="btn-ghost text-red">Delete comment</Submit></form>}
              {ownerId && <form action={adminBan.bind(null, ownerId, true)}><Submit className="btn-danger">Ban user</Submit></form>}
            </div>
          </div>
        );
      })}

      <h2 className="display-md pt-4">Faster clips</h2>
      <SpeedUpClips />

      <h2 className="display-md pt-4">Weekly challenge</h2>
      <form action={createChallenge} className="panel grid gap-3 p-4 sm:grid-cols-2">
        <label className="block sm:col-span-2"><span className="label">Title</span><input name="title" required maxLength={80} placeholder="Juggling week" className="input" /></label>
        <label className="block sm:col-span-2"><span className="label">Description</span><textarea name="description" maxLength={500} rows={2} placeholder="Most juggles in a row. Ball can't touch the ground!" className="input" /></label>
        <label className="block"><span className="label">Starts</span><input type="date" name="starts_on" required className="input" /></label>
        <label className="block"><span className="label">Ends</span><input type="date" name="ends_on" required className="input" /></label>
        <Submit className="btn sm:col-span-2">Create challenge</Submit>
      </form>

      <h2 className="display-md pt-4">Clubs families want on Wazza</h2>
      <p className="text-sm text-ink-soft">From the &ldquo;Bring this club to Wazza&rdquo; button in AI Match. Pitch the top ones first.</p>
      {!wanted?.length ? (
        <p className="text-sm text-ink-soft">No requests yet.</p>
      ) : (
        <div className="panel overflow-hidden">
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {wanted.map((w: any) => (
            <div key={w.domain} className="row flex items-center gap-4 px-4 py-3 text-sm">
              <span className="num w-10 text-center text-2xl">{w.requests}</span>
              <span className="min-w-0 flex-1">
                <a href={w.url} target="_blank" rel="noopener noreferrer" className="font-bold hover:underline">{w.club_name}</a>
                <span className="block truncate text-ink-soft">{w.domain}{w.towns ? ` · ${w.towns}` : ""}</span>
              </span>
            </div>
          ))}
        </div>
      )}

      <h2 className="display-md pt-4">College coaches to verify</h2>
      <p className="text-sm text-ink-soft">Open their staff page and confirm the name and school match before approving. Approved college coaches can message high school players (parent included).</p>
      {!colleges?.length && <p className="text-sm text-ink-soft">None.</p>}
      {colleges?.map((c) => (
        <div key={c.id} className="card flex flex-wrap items-center justify-between gap-2 text-sm">
          <span><span className="font-bold">{c.display_name}</span> · {c.college_school} · {c.college_division}{" "}
            <a href={c.college_staff_url ?? "#"} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold underline">Staff page</a></span>
          <form action={adminVerifyCollege.bind(null, c.id, true)}><Submit className="btn">Approve</Submit></form>
        </div>
      ))}

      <h2 className="display-md pt-4">Coaches waiting for verification</h2>
      <p className="text-sm text-ink-soft">Verify only after confirming club affiliation and a current SafeSport certificate.</p>
      {!coaches?.length && <p className="text-sm text-ink-soft">None.</p>}
      {coaches?.map((c) => (
        <div key={c.id} className="card flex items-center justify-between text-sm">
          <span>{c.display_name} {c.town ? `· ${c.town}` : ""} {c.banned && <span className="chip bg-red-wash">banned</span>}</span>
          <form action={adminVerifyCoach.bind(null, c.id, true)}><Submit className="btn">Verify</Submit></form>
        </div>
      ))}
    </div>
  );
}
