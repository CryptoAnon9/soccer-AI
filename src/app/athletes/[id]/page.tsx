import Submit from "@/components/Submit";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Film, MessageCircle, Pencil, Pin, Play, Trash2 } from "lucide-react";
import { withLinks } from "@/lib/reels";
import { getSessionProfile } from "@/lib/supabase/server";
import { fetchClips } from "@/lib/clips";
import ClipCard from "@/components/ClipCard";
import AthleteControls from "@/components/AthleteControls";
import PlayerSticker from "@/components/PlayerSticker";
import ShareButton from "@/components/ShareButton";
import { athleteName, LEVELS, LEVEL_LABEL, SKILLS } from "@/lib/constants";
import EndorsePanel from "@/components/EndorsePanel";
import CardViewTracker from "@/components/CardViewTracker";
import ShortlistButton from "@/components/ShortlistButton";
import { addHistory, deleteHistory, pinPost } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function AthletePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase, user, profile } = await getSessionProfile();
  const isCoach = profile?.role === "coach";
  const verifiedCoach = isCoach && !!(profile?.coach_verified || profile?.college_verified);
  // Everything that only needs the card id goes out at once.
  const [{ data: a }, { count: followers }, { data: myFollow }, clips, { data: history }, { data: endorsements }, { data: saved }, { data: cardParent }] = await Promise.all([
    supabase.from("athletes").select("*").eq("id", id).maybeSingle(),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("athlete_id", id),
    user
      ? supabase.from("follows").select("athlete_id").eq("athlete_id", id).eq("follower_id", user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    fetchClips(supabase, user?.id ?? null, { athleteId: id }),
    supabase.from("athlete_history").select("*").eq("athlete_id", id).order("season", { ascending: false }),
    supabase.from("endorsements").select("skill, coach_id, coach:profiles!endorsements_coach_id_fkey(display_name)").eq("athlete_id", id),
    isCoach && user ? supabase.from("shortlists").select("athlete_id").eq("coach_id", user.id).eq("athlete_id", id).maybeSingle() : Promise.resolve({ data: null }),
    // The parent to contact about this card (migration 0013); only used for teen-run cards below.
    verifiedCoach ? supabase.rpc("card_parent", { athlete: id }) : Promise.resolve({ data: null }),
  ]);
  if (!a) notFound();
  // Finished highlight reels: public ones for everyone, private ones for the family (migration 0021).
  const { data: reelRows } = await supabase.from("reels").select("*").eq("athlete_id", id).eq("status", "ready").order("created_at", { ascending: false }).limit(6);
  const reels = reelRows?.length ? await withLinks(reelRows) : [];
  const isOwner = user?.id === a.owner_id;
  const { data: owner } = isCoach && !isOwner ? await supabase.from("profiles").select("role").eq("id", a.owner_id).maybeSingle() : { data: null };
  const teenParent = owner?.role === "player" ? (cardParent as string | null) : null;
  // Whoever runs the card sees which verified coaches looked at it (migration 0016; empty before it).
  const { data: viewerRows } = isOwner ? await supabase.rpc("card_viewers", { athlete: id }) : { data: null };
  const viewers = (viewerRows ?? []) as { viewer_id: string; display_name: string; school: string | null; division: string | null; last_viewed: string; views: number }[];
  // group endorsements by skill
  const bySkill = new Map<string, string[]>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (endorsements ?? []).forEach((e: any) => bySkill.set(e.skill, [...(bySkill.get(e.skill) ?? []), e.coach?.display_name ?? "Coach"]));
  const myEndorsements = (endorsements ?? []).filter((e) => e.coach_id === user?.id).map((e) => e.skill as string);
  const pinned = clips.find((c) => c.id === a.featured_post_id);
  const ordered = pinned ? [pinned, ...clips.filter((c) => c.id !== pinned.id)] : clips;

  return (
    <div className="grid gap-10 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-8 lg:self-start">
        <div className="mx-auto max-w-[320px] space-y-5">
          <PlayerSticker a={a} />
          <div className="flex justify-center gap-8 text-center">
            <p><span className="num block text-3xl leading-none">{clips.length}</span><span className="text-sm text-ink-soft">{clips.length === 1 ? "clip" : "clips"}</span></p>
            <p><span className="num block text-3xl leading-none">{followers ?? 0}</span><span className="text-sm text-ink-soft">followers</span></p>
          </div>
          {a.grad_year && <p className="text-center text-sm font-semibold text-ink-soft">Class of {a.grad_year}</p>}
          {a.bio && <p className="text-center text-[15px]">{a.bio}</p>}
          {bySkill.size > 0 && (
            <div className="space-y-2">
              <p className="text-center text-sm font-semibold text-ink-soft">Endorsed by coaches</p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {[...bySkill.entries()].sort((x, y) => y[1].length - x[1].length).map(([k, names]) => (
                  <span key={k} title={names.join(", ")} className="chip-kit">{SKILLS[k] ?? k}{names.length > 1 ? ` ×${names.length}` : ""}</span>
                ))}
              </div>
            </div>
          )}
          {isCoach && !isOwner && (
            <div className="space-y-2">
              {/* Coaches reach families, never players directly (SafeSport). */}
              {owner?.role === "parent" && profile?.coach_verified && (
                <Link href={`/messages/new?to=${a.owner_id}&athlete=${id}`} className="btn w-full"><MessageCircle size={17} /> Message parent</Link>
              )}
              {owner?.role === "parent" && !profile?.coach_verified && (
                <p className="text-center text-xs text-ink-soft">Verified coaches can message this player&apos;s parent. <Link href="/support" className="underline">Get verified</Link></p>
              )}
              {/* Approved college coaches can message a teen directly; their parent is added to the chat. */}
              {owner?.role === "player" && profile?.college_verified && (
                <>
                  <Link href={`/messages/new?to=${a.owner_id}&athlete=${id}`} className="btn w-full"><MessageCircle size={17} /> Message player</Link>
                  <p className="text-center text-xs text-ink-soft">Their parent is included in the chat.</p>
                </>
              )}
              {owner?.role === "player" && teenParent && (
                <Link href={`/messages/new?to=${teenParent}&athlete=${id}`} className={profile?.college_verified ? "btn-ghost w-full" : "btn w-full"}><MessageCircle size={17} /> Message parent</Link>
              )}
              {owner?.role === "player" && !teenParent && !profile?.college_verified && (
                <p className="text-center text-xs text-ink-soft">
                  {profile?.coach_verified
                    ? "This player runs their own profile and hasn't linked a parent yet, so there's no one to message. Coaches reach teens through a parent."
                    : "Verified coaches can message this player's parent once they've linked one."}
                </p>
              )}
              <ShortlistButton athleteId={id} saved={!!saved} />
              {profile?.coach_verified && <EndorsePanel athleteId={id} mine={myEndorsements} />}
              {(profile?.coach_verified || profile?.college_verified) && (
                <p className="text-center text-xs text-ink-soft">The family can see that you viewed this card.</p>
              )}
            </div>
          )}
          {isCoach && !isOwner && <CardViewTracker athleteId={id} />}
          {isOwner && viewers.length > 0 && (
            <div className="panel space-y-2 p-4">
              <p className="text-sm font-bold">Coaches who viewed this card <span className="font-normal text-ink-soft">· last 30 days</span></p>
              <ul className="space-y-1.5">
                {viewers.map((v) => (
                  <li key={v.viewer_id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate"><span className="font-semibold">{v.display_name}</span>{v.school ? <span className="text-ink-soft"> · {v.school}{v.division ? ` (${v.division})` : ""}</span> : null}</span>
                    <span className="shrink-0 text-xs text-ink-soft">{new Date(v.last_viewed).toLocaleDateString("en-US", { month: "short", day: "numeric" })}{v.views > 1 ? ` · ${v.views}×` : ""}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {isOwner && <Link href={`/athletes/${id}/edit`} className="btn-ghost w-full"><Pencil size={16} /> Edit player card</Link>}
          {isOwner && clips.length >= 2 && <Link href={`/athletes/${id}/reel`} className="btn-ghost w-full"><Film size={16} /> Make a highlight reel</Link>}
          <div className="flex justify-center"><ShareButton variant="button" path={`/athletes/${id}`} title={`${athleteName(a)} on Wazza`} /></div>
          <AthleteControls
            athleteId={id}
            ownerId={a.owner_id}
            isOwner={isOwner}
            signedIn={!!user}
            following={!!myFollow}
            lookingForTeam={a.looking_for_team}
            commentsEnabled={a.comments_enabled}
          />
        </div>
      </aside>
      {reels.length > 0 && (
        <section aria-labelledby="reels-h" className="mx-auto max-w-[460px] space-y-2">
          <h2 id="reels-h" className="display-sm">Highlight reels</h2>
          <ul className="flex gap-3 overflow-x-auto pb-1">
            {reels.map((r) => (
              <li key={r.id} className="shrink-0">
                <Link href={`/reels/${r.id}`} className="relative grid h-40 w-24 place-items-center overflow-hidden rounded-xl bg-ink text-white active:opacity-80" aria-label={`Watch reel, ${r.clips} clips`}>
                  {r.poster_url && <img src={r.poster_url} alt="" className="absolute inset-0 h-full w-full object-cover" /> /* eslint-disable-line @next/next/no-img-element */}
                  <Play size={22} className="relative fill-white" />
                  <span className="absolute bottom-1.5 left-2 text-xs font-bold">{r.seconds ? `${Math.round(r.seconds)}s` : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Clips" className="space-y-12">
        {error && <p className="notice-red mx-auto max-w-[460px]">{error}</p>}
        <div className="mx-auto max-w-[460px] space-y-3">
          <h2 className="display-md">Career</h2>
          {history?.length ? (
            <ol className="panel overflow-hidden">
              {history.map((h) => (
                <li key={h.id} className="row flex items-start gap-4 p-4">
                  <span className="num w-20 shrink-0 text-lg leading-tight">{h.season}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{h.club ? `${h.club} ` : ""}{h.team_name}</span>
                    <span className="text-sm text-ink-soft">{h.level ? (LEVEL_LABEL[h.level] ?? "").replace(/ \(.*\)/, "") : ""}{h.honors ? `${h.level ? " · " : ""}${h.honors}` : ""}</span>
                  </span>
                  {isOwner && <form action={deleteHistory.bind(null, id, h.id)}><button className="icon-btn h-8 w-8" aria-label="Remove season"><Trash2 size={16} /></button></form>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-soft">{isOwner ? "Add past teams and honors. Coaches and recruiters look for this." : "No seasons added yet."}</p>
          )}
          {isOwner && (
            <details className="panel p-4">
              <summary className="cursor-pointer font-semibold text-kit">Add a season</summary>
              <form action={addHistory.bind(null, id)} className="mt-3 grid grid-cols-2 gap-3">
                <label className="block"><span className="label">Season</span><input name="season" required placeholder="2025-26" className="input" /></label>
                <label className="block"><span className="label">Level</span>
                  <select name="level" className="input"><option value="">Pick one</option>{LEVELS.map((l) => <option key={l} value={l}>{(LEVEL_LABEL[l] ?? l).replace(/ \(.*\)/, "")}</option>)}</select>
                </label>
                <label className="col-span-2 block"><span className="label">Team</span><input name="team_name" required placeholder="2014 Girls Blue" className="input" /></label>
                <label className="col-span-2 block"><span className="label">Club</span><input name="club" placeholder="South Huntington SC" className="input" /></label>
                <label className="col-span-2 block"><span className="label">Honors (optional)</span><input name="honors" maxLength={200} placeholder="League champions, team captain" className="input" /></label>
                <Submit className="btn col-span-2">Add season</Submit>
              </form>
            </details>
          )}
        </div>
        {clips.length === 0 ? (
          <div className="panel mx-auto max-w-[460px] px-6 py-14 text-center">
            <p className="display-sm">No clips yet</p>
            <p className="mt-1 text-ink-soft">{isOwner ? "Post a highlight and it shows up here and in the feed." : "Highlights will show up here."}</p>
            {isOwner && <Link href={`/upload?athlete=${id}`} className="btn mt-4">Post a highlight</Link>}
          </div>
        ) : (
          ordered.map((c) => (
            <div key={c.id} className="space-y-2">
              {(c.id === pinned?.id || isOwner) && (
                <div className="mx-auto flex max-w-[460px] items-center justify-between text-sm">
                  {c.id === pinned?.id ? <span className="chip-yellow"><Pin size={12} /> Pinned</span> : <span />}
                  {isOwner && (
                    <form action={pinPost.bind(null, id, c.id === pinned?.id ? null : c.id)}>
                      <button className="font-semibold text-ink-soft hover:text-ink">{c.id === pinned?.id ? "Unpin" : "Pin to top"}</button>
                    </form>
                  )}
                </div>
              )}
              <ClipCard clip={c} me={user?.id ?? null} />
            </div>
          ))
        )}
      </section>
    </div>
  );
}
