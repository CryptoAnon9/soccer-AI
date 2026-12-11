import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionProfile, signClipUrls } from "@/lib/supabase/server";
import { adminBan, adminDeleteComment, adminDeletePost, adminResolveReport, adminSetPostHidden, adminVerifyCoach } from "@/app/actions";
import { athleteName } from "@/lib/constants";

export const dynamic = "force-dynamic";

function hoursAgo(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 36e5);
}

export default async function AdminPage() {
  const { supabase, profile } = await getSessionProfile();
  if (!profile?.is_admin) redirect("/");

  const [{ data: reports }, { data: coaches }] = await Promise.all([
    supabase
      .from("reports")
      .select(`id, reason, created_at, post_id, comment_id,
        reporter:profiles!reports_reporter_id_fkey(display_name),
        post:posts(id, caption, video_path, hidden, athlete:athletes(id, first_name, last_initial, owner_id)),
        comment:comments(id, body, user_id, author:profiles(display_name)),
        team:teams(id, club_name, team_name, coach_id, description),
        athlete:athletes(id, first_name, last_initial, owner_id, bio)`)
      .eq("resolved", false)
      .order("created_at", { ascending: true })
      .limit(100),
    supabase.from("profiles").select("id, display_name, town, coach_verified, banned, created_at").eq("role", "coach").eq("coach_verified", false).order("created_at"),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rs = (reports ?? []) as any[];
  const urls = await signClipUrls(rs.filter((r) => r.post?.video_path).map((r) => r.post.video_path));
  const overdue = rs.filter((r) => hoursAgo(r.created_at) >= 20).length;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-black">Moderation</h1>
      <p className={`card text-sm ${overdue ? "bg-red-50 text-red-900" : "bg-green-50"}`}>
        {rs.length} open report{rs.length === 1 ? "" : "s"}.{" "}
        {overdue ? `${overdue} are close to or past the 24-hour response target. Handle these first.` : "Everything is within the 24-hour target."}
      </p>

      {rs.map((r) => {
        const ownerId: string | undefined = r.post?.athlete?.owner_id ?? r.comment?.user_id ?? r.team?.coach_id ?? r.athlete?.owner_id;
        const kind = r.post_id ? "Clip" : r.comment_id ? "Comment" : r.team_id ? "Team listing" : "Player card";
        return (
          <div key={r.id} className="card space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="font-semibold">{kind} reported by {r.reporter?.display_name}</span>
              <span className="text-neutral-500">{hoursAgo(r.created_at)}h ago</span>
            </div>
            <p className="rounded bg-neutral-50 p-2">“{r.reason}”</p>
            {r.post && (
              <>
                <p>
                  Player: <Link className="underline" href={`/athletes/${r.post.athlete.id}`}>{athleteName(r.post.athlete)}</Link>
                  {r.post.hidden && <span className="chip ml-2 bg-amber-100">auto-hidden</span>}
                </p>
                {urls[r.post.video_path] && <video src={urls[r.post.video_path]} controls className="max-h-72 rounded bg-black" />}
                {r.post.caption && <p>Caption: {r.post.caption}</p>}
              </>
            )}
            {r.comment && <p>Comment by {r.comment.author?.display_name}: “{r.comment.body}”</p>}
            {r.team && <p>Team: <Link className="underline" href={`/teams/${r.team.id}`}>{r.team.club_name} · {r.team.team_name}</Link>{r.team.description ? ` · “${r.team.description.slice(0, 200)}”` : ""}</p>}
            {r.athlete && <p>Player card: <Link className="underline" href={`/athletes/${r.athlete.id}`}>{athleteName(r.athlete)}</Link>{r.athlete.bio ? ` · “${r.athlete.bio}”` : ""}</p>}
            {!r.post && !r.comment && !r.team && !r.athlete && <p className="text-neutral-500">Content already deleted.</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              <form action={adminResolveReport.bind(null, r.id)}><button className="btn-ghost">Dismiss (no violation)</button></form>
              {r.post && (
                <form action={adminSetPostHidden.bind(null, r.post.id, !r.post.hidden)}>
                  <button className="btn-ghost">{r.post.hidden ? "Restore clip" : "Hide clip"}</button>
                </form>
              )}
              {r.post && <form action={adminDeletePost.bind(null, r.post.id)}><button className="btn-ghost text-red-700">Delete clip</button></form>}
              {r.comment && <form action={adminDeleteComment.bind(null, r.comment.id)}><button className="btn-ghost text-red-700">Delete comment</button></form>}
              {ownerId && <form action={adminBan.bind(null, ownerId, true)}><button className="btn bg-red-700 hover:bg-red-800">Ban user</button></form>}
            </div>
          </div>
        );
      })}

      <h2 className="text-lg font-bold">Coaches waiting for verification</h2>
      <p className="text-sm text-neutral-600">Verify only after confirming club affiliation and a current SafeSport certificate.</p>
      {!coaches?.length && <p className="text-sm text-neutral-500">None.</p>}
      {coaches?.map((c) => (
        <div key={c.id} className="card flex items-center justify-between text-sm">
          <span>{c.display_name} {c.town ? `· ${c.town}` : ""} {c.banned && <span className="chip bg-red-100">banned</span>}</span>
          <form action={adminVerifyCoach.bind(null, c.id, true)}><button className="btn">Verify</button></form>
        </div>
      ))}
    </div>
  );
}
