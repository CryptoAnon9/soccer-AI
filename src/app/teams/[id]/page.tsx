import Submit from "@/components/Submit";
import { notFound } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, CalendarDays, CalendarPlus, Clapperboard, Clock, Lock, MapPin, Megaphone, MessageCircle, Pencil, Play, Send, Trash2, Trophy, Users, Wallet } from "lucide-react";
import { fetchClips } from "@/lib/clips";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { getSessionProfile } from "@/lib/supabase/server";
import { closeOpening, createOpening, deleteTeamUpdate, replyInterest, sendInterest, toggleRsvp } from "@/app/actions";
import { siteUrl } from "@/lib/email";
import { inviteUrl } from "@/lib/teamInvite";
import TeamInvite from "@/components/TeamInvite";
import { TeamUpdateComposer } from "@/components/TeamUpdates";
import RosterButton from "@/components/RosterButton";
import PushToggle from "@/components/PushToggle";
import { ageGroup, athleteName, LEVEL_LABEL, OPENING_KIND_LABEL, POSITIONS } from "@/lib/constants";

export const dynamic = "force-dynamic";

const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };
const STATUS: Record<string, string> = { sent: "Waiting for coach", invited: "Invited", declined: "Not this time" };
const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

type RosterRow = { athlete_id: string; first_name: string; last_initial: string; birth_year: number; positions: string[]; joined_at: string; mine: boolean; contact_id: string | null };
const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 604800) return `${Math.round(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

export default async function TeamPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ joined?: string; new?: string; posted?: string; sent?: string }> }) {
  const { id } = await params;
  const { joined, new: isNew, posted, sent } = await searchParams;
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

  // Roster, updates and invite link (migration 0019). Before it runs these just come back empty.
  const [{ data: interests }, { data: coachProfile }, { data: rsvps }, counts, { data: rosterRows }, { data: updates }, { data: inviteCode }] = await Promise.all([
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
    user ? supabase.rpc("team_roster", { t: id }) : Promise.resolve({ data: [] }),
    user ? supabase.from("team_posts").select("id, body, created_at").eq("team_id", id).order("created_at", { ascending: false }).limit(20) : Promise.resolve({ data: [] }),
    isCoach ? supabase.rpc("team_invite_code", { t: id }) : Promise.resolve({ data: null }),
  ]);
  const roster = (rosterRows ?? []) as RosterRow[];
  // Team clips (migration 0024) and, for the coach, the clips they've sent to families.
  const [teamClips, { data: offers }] = await Promise.all([
    fetchClips(supabase, user?.id ?? null, { teamId: id, limit: 12 }),
    isCoach
      ? supabase.from("clip_offers").select("id, status, created_at, caption, athlete:athletes(first_name, last_initial)").eq("team_id", id).order("created_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const onTeam = roster.some((r) => r.mine);
  const families = new Set(roster.map((r) => r.contact_id ?? r.athlete_id)).size;
  let invite: { url: string; qr: string } | null = null;
  if (isCoach && typeof inviteCode === "string") {
    const host = (await headers()).get("host");
    const url = inviteUrl(siteUrl() || (host ? `https://${host}` : ""), inviteCode);
    invite = { url, qr: await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" }) };
  }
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

      {joined && onTeam && (
        <>
          <p className="notice" role="status">You&apos;re on the team. The coach can message you now, and you&apos;ll get team updates here and in Activity.</p>
          <PushToggle variant="banner" />
        </>
      )}

      {isNew && isCoach && (
        <div className="notice" role="status">
          <p className="font-bold">Your team is live.</p>
          <p className="mt-1">Next: send the invite link below to your team&apos;s parents. When they join, you can message them and post team updates. Want new players? Post an opening further down.</p>
        </div>
      )}

      {posted && isCoach && <p className="notice" role="status">Your team clip is up. It&apos;s in the feed and below under Team clips.</p>}
      {sent && isCoach && <p className="notice" role="status">Sent. The family gets a notification and the clip goes on their player&apos;s card once they approve it.</p>}

      {invite && <TeamInvite teamId={id} teamName={team.team_name} url={invite.url} qrSvg={invite.qr} />}

      {(isCoach || onTeam) && (
        <section className="space-y-3" aria-labelledby="updates-h">
          <h2 id="updates-h" className="display-md">Team updates</h2>
          {isCoach && <div className="panel p-5"><TeamUpdateComposer teamId={id} families={families} /></div>}
          {(updates ?? []).length === 0 ? (
            <p className="text-ink-soft">{isCoach ? "Updates you post go to every family on the team." : "No updates from the coach yet."}</p>
          ) : (
            <ul className="panel divide-y divide-line overflow-hidden">
              {(updates ?? []).map((u) => (
                <li key={u.id} className="flex gap-3 p-4 sm:p-5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-white"><Megaphone size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink-soft">Coach {team.coach?.display_name} · {ago(u.created_at)}</p>
                    <p className="mt-0.5 whitespace-pre-line break-words text-[15px]">{u.body}</p>
                  </div>
                  {isCoach && (
                    <form action={deleteTeamUpdate.bind(null, u.id, id)}>
                      <button aria-label="Delete update" className="icon-btn text-ink-soft"><Trash2 size={16} /></button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {(isCoach || teamClips.length > 0) && (
        <section className="space-y-3" aria-labelledby="clips-h">
          <div className="flex items-center justify-between gap-3">
            <h2 id="clips-h" className="display-md">Team clips</h2>
            {isCoach && <Link href={`/upload?team=${id}`} className="btn"><Clapperboard size={16} /> Post a clip</Link>}
          </div>
          {teamClips.length === 0 ? (
            <p className="text-ink-soft">Post goals, training sessions or a tryout promo for the whole team. To give one player a clip, use Send clip next to their name in the roster.</p>
          ) : (
            <ul className="grid grid-cols-3 gap-1 sm:gap-2">
              {teamClips.map((c) => (
                <li key={c.id}>
                  <Link href={`/clips/${c.id}`} className="group relative block aspect-[9/16] overflow-hidden rounded-xl bg-ink">
                    {c.poster_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.poster_url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                    ) : (
                      <span className="grid h-full place-items-center text-white/40"><Play size={28} /></span>
                    )}
                    {c.caption && <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pb-2 pt-6 text-[13px] font-bold text-white">{c.caption}</span>}
                    {c.visibility === "private" && <Lock size={13} className="absolute right-2 top-2 text-white" />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {isCoach && (offers ?? []).length > 0 && (
            <div className="panel overflow-hidden">
              <p className="border-b border-line px-4 py-2.5 text-sm font-bold sm:px-5">Clips you sent to families</p>
              <ul className="divide-y divide-line">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {(offers ?? []).map((o: any) => (
                  <li key={o.id} className="flex items-center gap-3 px-4 py-2.5 text-sm sm:px-5">
                    <Send size={15} className="shrink-0 text-ink-soft" />
                    <span className="min-w-0 flex-1 truncate"><span className="font-semibold">{o.athlete ? athleteName(o.athlete) : "Player"}</span>{o.caption ? <span className="text-ink-soft"> · {o.caption}</span> : null}</span>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${o.status === "approved" ? "bg-ink text-white" : o.status === "declined" ? "bg-field text-ink-soft" : "bg-brand text-ink"}`}>
                      {o.status === "approved" ? "Posted" : o.status === "declined" ? "Declined" : "Waiting"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {(isCoach || onTeam) && (
        <section className="space-y-3" aria-labelledby="roster-h">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="roster-h" className="display-md">Roster</h2>
            <span className="text-sm font-semibold text-ink-soft">{roster.length} {roster.length === 1 ? "player" : "players"} · only the team can see this</span>
          </div>
          {roster.length === 0 ? (
            <p className="text-ink-soft">No one yet. Share the invite link above with your families.</p>
          ) : (
            <ul className="panel divide-y divide-line overflow-hidden">
              {roster.map((r) => (
                <li key={r.athlete_id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <span className="num grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-field text-base">{ageGroup(r.birth_year)}</span>
                  <Link href={`/athletes/${r.athlete_id}`} className="min-w-0 flex-1">
                    <span className="block truncate font-bold hover:underline">{athleteName(r)}{r.mine && <span className="ml-1.5 font-semibold text-ink-soft">(yours)</span>}</span>
                    {r.positions?.length > 0 && <span className="block text-sm text-ink-soft">{r.positions.join(" / ")}</span>}
                  </Link>
                  {isCoach && <Link href={`/upload?team=${id}&to=${r.athlete_id}`} aria-label={`Send ${athleteName(r)} a clip`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-kit"><Send size={15} /> <span className="hidden sm:inline">Send clip</span></Link>}
                  {isCoach && (r.contact_id ? (
                    <Link href={`/messages/new?to=${r.contact_id}&athlete=${r.athlete_id}&team=${id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-kit"><MessageCircle size={15} /> Message</Link>
                  ) : (
                    <span className="text-xs text-ink-soft">No parent linked yet</span>
                  ))}
                  {(isCoach || r.mine) && <RosterButton teamId={id} athleteId={r.athlete_id} name={athleteName(r)} leaving={!isCoach} />}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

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
          <Submit className="btn">Post opening</Submit>
        </form>
      )}

      <section className="space-y-3">
        <h2 className="display-md">Openings</h2>
        {!openings?.length && <p className="text-ink-soft">{isCoach ? "Post an opening above when you have a spot or tryout. Families looking for a team will see it." : "No openings right now."}</p>}
        {openings?.map((o) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const forThis = (interests ?? []).filter((i: any) => i.opening_id === o.id) as any[];
          return (
            <article key={o.id} className={`panel overflow-hidden ${o.is_open ? "" : "opacity-60"}`}>
              <div className="space-y-2 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={o.is_open ? "chip-yellow" : "chip"}>{OPENING_KIND_LABEL[o.kind]}{o.is_open ? "" : " · closed"}</span>
                  {o.event_date && <span className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft"><CalendarDays size={15} /> {fmt(o.event_date)}{o.event_time ? `, ${o.event_time}` : ""}</span>}
                  {o.location && <a href={`https://maps.apple.com/?q=${encodeURIComponent(`${o.location}, ${team.town ?? ""}`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft underline-offset-2 hover:underline"><MapPin size={15} /> {o.location}</a>}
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
                          <Submit className={going ? "btn" : "btn-ghost"}>{going ? `${athleteName(a)} is going ✓` : `${athleteName(a)} is going`}</Submit>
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
                          <Submit name="status" value="invited" className="btn">Invite</Submit>
                          <Submit name="status" value="declined" className="btn-ghost">Decline</Submit>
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
                        <Submit className="btn" pendingText="Sending…">Tell the coach{myAthletes.length === 1 ? ` ${athleteName(myAthletes[0])}` : ""} is interested</Submit>
                        <span className="text-xs text-ink-soft">The coach will also be able to see this player&apos;s private clips.</span>
                      </div>
                    </form>
                  )}
                </div>
              )}
              {!user && o.is_open && (
                <div className="border-t border-line p-5"><Link href={`/login?next=${encodeURIComponent(`/teams/${id}`)}`} className="btn-ghost">Sign in to tell the coach you&apos;re interested</Link></div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
