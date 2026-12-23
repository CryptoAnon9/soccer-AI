import Submit from "@/components/Submit";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Globe, MapPin, Pencil, Trash2, UserPlus } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { deleteClubAnnouncement, postClubAnnouncement, requestClubJoin, setClubMember, toggleClubFollow } from "@/app/actions";
import { ageGroup, LEVEL_LABEL } from "@/lib/constants";

export const dynamic = "force-dynamic";
const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };

export default async function ClubPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase, user, profile } = await getSessionProfile();
  const { data: club } = await supabase.from("clubs").select("*, owner:profiles!clubs_owner_id_fkey(display_name)").eq("id", id).maybeSingle();
  if (!club) notFound();
  const isOwner = user?.id === club.owner_id;

  const [{ data: teams }, { data: members }, { data: posts }, { count: followers }, { data: myFollow }] = await Promise.all([
    supabase.from("teams").select("id, team_name, birth_year, gender, level, coach:profiles(display_name)").eq("club_id", id).order("birth_year", { ascending: false }),
    supabase.from("club_members").select("user_id, status, member:profiles(display_name, coach_verified)").eq("club_id", id),
    supabase.from("club_posts").select("id, body, created_at, author_id, author:profiles(display_name)").eq("club_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("club_follows").select("*", { count: "exact", head: true }).eq("club_id", id),
    user ? supabase.from("club_follows").select("club_id").eq("club_id", id).eq("user_id", user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ms = (members ?? []) as any[];
  const active = ms.filter((m) => m.status === "active");
  const pending = ms.filter((m) => m.status === "pending");
  const mine = ms.find((m) => m.user_id === user?.id);
  const canPost = isOwner || mine?.status === "active";

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <section className="panel overflow-hidden">
        <div className="flex items-center gap-5 p-5 sm:p-6">
          {club.logo_url ? <img src={club.logo_url} alt="" className="h-20 w-20 rounded-2xl object-cover" /> : <span className="grid h-20 w-20 place-items-center rounded-2xl bg-ink font-display text-4xl font-extrabold text-white">{club.name.slice(0, 2).toUpperCase()}</span>}
          <div className="min-w-0">
            <h1 className="display-lg break-words">{club.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-soft">
              {club.town && <span className="inline-flex items-center gap-1"><MapPin size={14} /> {club.town}</span>}
              {club.website && <a href={club.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-kit"><Globe size={14} /> Website</a>}
              <span>{followers ?? 0} followers</span>
            </p>
          </div>
        </div>
        {club.description && <p className="whitespace-pre-line border-t border-line p-5 text-[15px] sm:p-6">{club.description}</p>}
        <div className="flex flex-wrap gap-2 border-t border-line p-4 sm:px-6">
          {user && !isOwner && (
            <form action={toggleClubFollow.bind(null, id, !myFollow)}>
              <Submit className={myFollow ? "btn-ghost" : "btn"}>{myFollow ? <><Check size={16} /> Following</> : "Follow club"}</Submit>
            </form>
          )}
          {profile?.role === "coach" && !isOwner && !mine && (
            <form action={requestClubJoin.bind(null, id)}><Submit className="btn-ghost"><UserPlus size={16} /> I coach here</Submit></form>
          )}
          {mine?.status === "pending" && <span className="chip self-center">Join request sent</span>}
          {isOwner && <Link href={`/clubs/${id}/edit`} className="btn-ghost"><Pencil size={16} /> Edit club page</Link>}
          {!user && <Link href={`/login?next=${encodeURIComponent(`/clubs/${id}`)}`} className="btn">Sign in to follow</Link>}
        </div>
      </section>

      {error && <p className="notice-red">{error}</p>}

      {isOwner && pending.length > 0 && (
        <section className="space-y-2">
          <h2 className="display-sm">Coaches asking to join</h2>
          <div className="panel overflow-hidden">
            {pending.map((m) => (
              <div key={m.user_id} className="row flex items-center justify-between gap-3 p-4">
                <span className="font-semibold">{m.member?.display_name}{m.member?.coach_verified ? " ✓" : ""}</span>
                <span className="flex gap-2">
                  <form action={setClubMember.bind(null, id, m.user_id, true)}><Submit className="btn">Approve</Submit></form>
                  <form action={setClubMember.bind(null, id, m.user_id, false)}><Submit className="btn-ghost">Decline</Submit></form>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="display-md">Teams</h2>
        {!teams?.length ? <p className="text-ink-soft">No teams linked yet. Coaches link their team from the team&apos;s edit page.</p> : (
          <div className="panel overflow-hidden">
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {teams.map((t: any) => (
              <Link key={t.id} href={`/teams/${t.id}`} className="row flex items-center gap-4 p-3.5 hover:bg-field/60">
                <span className="flex w-14 flex-col items-center rounded-xl bg-ink py-1.5 text-white"><span className="num text-2xl leading-none">{ageGroup(t.birth_year)}</span><span className="text-[10px] font-semibold text-white/70">{GENDER[t.gender]}</span></span>
                <span><span className="block font-bold">{t.team_name}</span><span className="text-sm text-ink-soft">{(LEVEL_LABEL[t.level] ?? "").replace(/ \(.*\)/, "")} · Coach {t.coach?.display_name}</span></span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="display-md">Announcements</h2>
        {canPost && (
          <form action={postClubAnnouncement.bind(null, id)} className="panel space-y-3 p-4">
            <textarea name="body" required maxLength={1000} rows={3} placeholder="Spring tryouts are open, field changes, events…" className="input" />
            <Submit className="btn">Post announcement</Submit>
          </form>
        )}
        {!posts?.length ? <p className="text-ink-soft">No announcements yet.</p> : (
          <div className="panel overflow-hidden">
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {posts.map((p: any) => (
              <article key={p.id} className="row space-y-1 p-4">
                <div className="flex items-center justify-between text-sm text-ink-soft">
                  <span>{p.author?.display_name} · {new Date(p.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                  {(isOwner || p.author_id === user?.id) && <form action={deleteClubAnnouncement.bind(null, id, p.id)}><button className="icon-btn h-8 w-8" aria-label="Delete announcement"><Trash2 size={15} /></button></form>}
                </div>
                <p className="whitespace-pre-line text-[15px]">{p.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="display-sm">Coaches</h2>
        <p className="text-[15px]">{[club.owner?.display_name, ...active.map((m) => m.member?.display_name)].filter(Boolean).join(", ")}</p>
      </section>
    </div>
  );
}
