import { notFound } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, CalendarDays, CalendarPlus, Clock, MapPin, MessageCircle, Pencil, Trophy, Users, Wallet } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { closeOpening, createOpening, replyInterest, sendInterest, toggleRsvp } from "@/app/actions";
import { ageGroup, athleteName, LEVEL_LABEL, OPENING_KIND_LABEL, POSITIONS } from "@/lib/constants";

export const dynamic = "force-dynamic";

const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };
const STATUS: Record<string, string> = { sent: "Waiting for coach", invited: "Invited", declined: "Not this time" };
const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSessionProfile();
  // Two rounds of queries instead of five: everything that only needs the team id goes out together.
  const [{ data: team }, { data: openings }, { data: myAthletes }] = await Promise.all([
    supabase.from("teams").select("*, coach:profiles(display_name, coach_verified), club:clubs(id, name, logo_url)").eq("id", id).maybeSingle(),
    supabase.from("openings").select("*").eq("team_id", id).order("is_open", { ascending: false }).order("created_at", { ascending: false }),
    user && profile?.role !== "coach"
      ? supabase.from("athletes").select("id, first_name, last_initial").eq("owner_id", user.id)
      : Promise.resolve({ data: [] as { id: string; first_name: string; last_initial: string }[] }),
  ]);
  if (!team) notFound();
  const isCoach = user?.id === team.coach_id;
  const openIds = (openings ?? []).map((o) => o.id);
  const tryoutIds = (openings ?? []).filter((o) => o.kind === "tryout").map((o) => o.id);

  const [{ data: interests }, { data: coachProfile }, { data: rsvps }, counts] = await Promise.all([
    openIds.length
      ? supabase
          .from("interests")
          .select("id, opening_id, note, status, coach_reply, athlete:athletes(id, first_name, last_initial, birth_year, positions, level), sender:profiles(id, display_name, role)")
          .in("opening_id", openIds)
      : Promise.resolve({ data: [] as never[] }),
    // A player can message this coach only if they're an approved college coach ("*" so this works before migration 0012).
    profile?.role === "player"
      ? supabase.from("profiles").select("*").eq("id", team.coach_id).maybeSingle()
      : Promise.resolve({ data: null }),
    tryoutIds.length && user
      ? supabase.from("rsvps").select("opening_id, athlete_id, sender_id, athlete:athletes(first_name, last_initial)").in("opening_id", tryoutIds)
      : Promise.resolve({ data: [] as never[] }),
    Promise.all(tryoutIds.map(async (oid) => [oid, (await supabase.rpc("rsvp_count", { o: oid })).data as number] as const)),
  ]);
  const collegeCoach = !!coachProfile?.college_verified;
  const rsvpCount = new Map(counts);

  const facts = [
    { icon: MapPin, text: team.town },
    team.league && { icon: Trophy, text: team.league },
    team.practice_schedule && { icon: Clock, text: team.practice_schedule },
    team.annual_cost && { icon: Wallet, text: team.annual_cost },
  ].filter(Boolean) as { icon: typeof MapPin; text: string }[];

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <section className="panel overflow-hidden">
        <div className="flex items-stretch gap-5 border-b border-line p-5 sm:p-6">
          <div className="flex w-24 shrink-0 flex-col items-center justify-center rounded-2xl bg-ink py-3 text-white sm:w-28">
            <span className="num text-5xl leading-none">{ageGroup(team.birth_year)}</span>
            <span className="mt-1 text-xs font-semibold text-white/70">{GENDER[team.gender]} {team.birth_year}</span>
          </div>
          <div className="min-w-0 self-center">
            {team.club ? (
              <Link href={`/clubs/${team.club.id}`} className="inline-flex items-center gap-2 font-semibold text-ink-soft hover:text-kit">
                {team.club.logo_url && <img src={team.club.logo_url} alt="" className="h-6 w-6 rounded-md object-cover" />}
                {team.club.name}
              </Link>
            ) : <p className="font-semibold text-ink-soft">{team.club_name}</p>}
            <h1 className="display-lg break-words">{team.team_name}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm">
              <span className="chip-kit">{LEVEL_LABEL[team.level]}</span>
              <span className="inline-flex items-center gap-1 text-ink-soft">
                Coach {team.coach?.display_name}
                {team.coach?.coach_verified && <BadgeCheck size={16} className="text-kit" aria-label="Verified coach" />}
              </span>
            </p>
          </div>
        </div>
        <div className="grid gap-x-6 gap-y-2.5 p-5 sm:grid-cols-2 sm:p-6">
          {facts.map(({ icon: Icon, text }) => (
            <p key={text} className="flex items-center gap-2.5 text-[15px]"><Icon size={18} className="shrink-0 text-ink-soft" /> {text}</p>
          ))}
        </div>
        {team.description && <p className="whitespace-pre-line border-t border-line p-5 text-[15px] leading-relaxed sm:p-6">{team.description}</p>}
        {!isCoach && user && (profile?.role !== "player" || collegeCoach) && (
          <div className="border-t border-line px-5 py-4 sm:px-6">
            <Link href={`/messages/new?to=${team.coach_id}&team=${id}`} className="btn"><MessageCircle size={17} /> Message coach</Link>
            {profile?.role === "player" && <p className="mt-2 text-xs text-ink-soft">College program. Your linked parent is included in the chat.</p>}
          </div>
        )}
        {isCoach && (
          <div className="border-t border-line px-5 py-3 sm:px-6"><Link href={`/teams/${id}/edit`} className="inline-flex items-center gap-2 text-sm font-semibold text-kit"><Pencil size={15} /> Edit team</Link></div>
        )}
        {!team.coach?.coach_verified && (
          <p className="border-t border-line px-5 py-3 text-xs text-ink-soft sm:px-6">This coach hasn&apos;t been verified yet. Verified coaches have confirmed club affiliation and SafeSport certification.</p>
        )}
      </section>

      {isCoach && (
        <form action={createOpening.bind(null, id)} className="panel space-y-4 p-5 sm:p-6">
          <h2 className="display-sm">Post an opening</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="label">Type</span>
              <select name="kind" className="input">
                {Object.entries(OPENING_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label><span className="label">Date (optional)</span><input type="date" name="event_date" className="input" /></label>
            <label><span className="label">Time (optional)</span><input name="event_time" maxLength={20} placeholder="6:00 PM" className="input" /></label>
            <label><span className="label">Location (optional)</span><input name="location" maxLength={160} placeholder="Gateway Park, Field 2" className="input" /></label>
          </div>
          <fieldset>
            <legend className="label">Positions needed</legend>
            <div className="flex flex-wrap gap-2">
              {POSITIONS.map((p) => (
                <label key={p} className="pick"><input type="checkbox" name="positions" value={p} className="sr-only" />{p}</label>
              ))}
            </div>
          </fieldset>
          <label className="block"><span className="label">Details</span>
            <textarea name="details" rows={3} placeholder="What you're looking for, tryout location, what to bring" className="input" />
          </label>
          <button className="btn">Post opening</button>
        </form>
      )}

      <section className="space-y-3">
        <h2 className="display-md">Openings</h2>
        {!openings?.length && <p className="text-ink-soft">No openings right now.</p>}
        {openings?.map((o) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const forThis = (interests ?? []).filter((i: any) => i.opening_id === o.id) as any[];
          return (
            <article key={o.id} className={`panel overflow-hidden ${o.is_open ? "" : "opacity-60"}`}>
              <div className="space-y-2 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={o.is_open ? "chip-yellow" : "chip"}>{OPENING_KIND_LABEL[o.kind]}{o.is_open ? "" : " · closed"}</span>
                  {o.event_date && <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft"><CalendarDays size={15} /> {fmt(o.event_date)}{o.event_time ? `, ${o.event_time}` : ""}</span>}
                  {o.location && <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft"><MapPin size={15} /> {o.location}</span>}
                  {o.kind === "tryout" && (rsvpCount.get(o.id) ?? 0) > 0 && <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft"><Users size={15} /> {rsvpCount.get(o.id)} going</span>}
                  {isCoach && o.is_open && (
                    <form action={closeOpening.bind(null, o.id, id)} className="ml-auto"><button className="text-sm font-semibold text-ink-soft hover:text-ink">Close opening</button></form>
                  )}
                </div>
                {o.positions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">{o.positions.map((p: string) => <span key={p} className="num grid h-8 min-w-10 place-items-center rounded-md border-2 border-ink px-1.5 text-base">{p}</span>)}</div>
                )}
                {o.details && <p className="whitespace-pre-line text-[15px]">{o.details}</p>}
                {o.kind === "tryout" && o.is_open && o.event_date && (
                  <a href={`/api/ics/${o.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-kit"><CalendarPlus size={15} /> Add to calendar</a>
                )}
                {o.kind === "tryout" && o.is_open && !isCoach && user && (myAthletes?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {myAthletes!.map((a) => {
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      const going = (rsvps ?? []).some((r: any) => r.opening_id === o.id && r.athlete_id === a.id);
                      return (
                        <form key={a.id} action={toggleRsvp.bind(null, o.id, id, a.id, !going)}>
                          <button className={going ? "btn" : "btn-ghost"}>{going ? `${athleteName(a)} is going ✓` : `${athleteName(a)} is going`}</button>
                        </form>
                      );
                    })}
                  </div>
                )}
                {isCoach && o.kind === "tryout" && (rsvps ?? []).filter((r: { opening_id: string }) => r.opening_id === o.id).length > 0 && (
                  <p className="text-sm text-ink-soft">
                    Going: {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {(rsvps ?? []).filter((r: any) => r.opening_id === o.id).map((r: any) => athleteName(r.athlete)).join(", ")}
                  </p>
                )}
              </div>

              {isCoach && forThis.length > 0 && (
                <div className="border-t border-line bg-field/50">
                  <p className="px-5 pt-4 text-sm font-semibold text-ink-soft">{forThis.length} interested</p>
                  {forThis.map((i) => (
                    <div key={i.id} className="row space-y-2 p-5">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <Link href={`/athletes/${i.athlete.id}`} className="font-bold underline-offset-2 hover:underline">{athleteName(i.athlete)}</Link>
                        <span className="text-sm text-ink-soft">{ageGroup(i.athlete.birth_year)}, {LEVEL_LABEL[i.athlete.level]?.replace(/ \(.*\)/, "")}{i.athlete.positions.length ? `, ${i.athlete.positions.join("/")}` : ""} · from {i.sender?.display_name}</span>
                      </div>
                      {i.note && <p className="text-[15px]">&ldquo;{i.note}&rdquo;</p>}
                      <form action={replyInterest.bind(null, i.id, id)} className="space-y-2">
                        <textarea name="coach_reply" defaultValue={i.coach_reply ?? ""} rows={2} placeholder="Reply to the family: tryout time, next steps" className="input" />
                        <div className="flex flex-wrap items-center gap-2">
                          <button name="status" value="invited" className="btn">Invite</button>
                          <button name="status" value="declined" className="btn-ghost">Decline</button>
                          <span className="text-sm text-ink-soft">{STATUS[i.status]}</span>
                          {i.sender?.role === "parent" && (
                            <Link href={`/messages/new?to=${i.sender.id}&athlete=${i.athlete.id}&team=${id}`} className="ml-auto inline-flex items-center gap-1.5 text-sm font-semibold text-kit"><MessageCircle size={15} /> Message family</Link>
                          )}
                        </div>
                      </form>
                    </div>
                  ))}
                </div>
              )}

              {!isCoach && o.is_open && user && myAthletes && myAthletes.length > 0 && (
                <div className="border-t border-line bg-field/50 p-5">
                  {forThis.length > 0 ? (
                    forThis.map((i) => (
                      <div key={i.id} className="text-[15px]">
                        <p>Interest sent for <strong>{athleteName(i.athlete)}</strong>: <span className={i.status === "invited" ? "font-bold text-kit" : "font-semibold"}>{STATUS[i.status]}</span></p>
                        {i.coach_reply && <p className="mt-1">Coach: &ldquo;{i.coach_reply}&rdquo;</p>}
                      </div>
                    ))
                  ) : (
                    <form action={sendInterest.bind(null, o.id, id)} className="space-y-3">
                      {myAthletes.length > 1 && (
                        <label className="block"><span className="label">Player</span>
                          <select name="athlete_id" className="input">
                            {myAthletes.map((a) => <option key={a.id} value={a.id}>{athleteName(a)}</option>)}
                          </select>
                        </label>
                      )}
                      {myAthletes.length === 1 && <input type="hidden" name="athlete_id" value={myAthletes[0].id} />}
                      <textarea name="note" rows={2} maxLength={1000} placeholder="Note to the coach (optional)" className="input" />
                      <div className="flex flex-wrap items-center gap-3">
                        <button className="btn">Send interest{myAthletes.length === 1 ? ` for ${athleteName(myAthletes[0])}` : ""}</button>
                        <span className="text-xs text-ink-soft">The coach will also be able to see this player&apos;s private clips.</span>
                      </div>
                    </form>
                  )}
                </div>
              )}
              {!user && o.is_open && (
                <div className="border-t border-line p-5"><Link href="/login" className="btn-ghost">Sign in to send interest</Link></div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
