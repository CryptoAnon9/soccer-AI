import { notFound } from "next/navigation";
import Link from "next/link";
import { getSessionProfile } from "@/lib/supabase/server";
import { closeOpening, createOpening, replyInterest, sendInterest } from "@/app/actions";
import { ageGroup, athleteName, LEVEL_LABEL, OPENING_KIND_LABEL, POSITIONS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSessionProfile();
  const { data: team } = await supabase.from("teams").select("*, coach:profiles(display_name, coach_verified)").eq("id", id).maybeSingle();
  if (!team) notFound();
  const isCoach = user?.id === team.coach_id;

  const { data: openings } = await supabase.from("openings").select("*").eq("team_id", id).order("created_at", { ascending: false });
  const openIds = (openings ?? []).map((o) => o.id);

  // Coach sees incoming interest; families see their own athletes + what they've already sent.
  const { data: interests } = openIds.length
    ? await supabase
        .from("interests")
        .select("id, opening_id, note, status, coach_reply, athlete:athletes(id, first_name, last_initial, birth_year, positions, level), sender:profiles(display_name)")
        .in("opening_id", openIds)
    : { data: [] };
  const { data: myAthletes } = user && profile?.role !== "coach"
    ? await supabase.from("athletes").select("id, first_name, last_initial").eq("owner_id", user.id)
    : { data: [] };

  return (
    <div className="space-y-4">
      <section className="card space-y-2">
        <p className="text-sm text-neutral-500">{team.club_name}</p>
        <h1 className="text-2xl font-black">{team.team_name}</h1>
        <div className="flex flex-wrap gap-1">
          <span className="chip">{team.gender} {ageGroup(team.birth_year)} ({team.birth_year})</span>
          <span className="chip">{LEVEL_LABEL[team.level]}</span>
          {team.league && <span className="chip">{team.league}</span>}
          <span className="chip">📍 {team.town}</span>
        </div>
        {team.practice_schedule && <p className="text-sm">🗓️ {team.practice_schedule}</p>}
        {team.annual_cost && <p className="text-sm">💵 {team.annual_cost}</p>}
        {team.description && <p className="whitespace-pre-line text-sm">{team.description}</p>}
        <p className="text-xs text-neutral-500">
          Coach: {team.coach?.display_name} {team.coach?.coach_verified ? "✅ Verified" : "(not yet verified)"}
        </p>
      </section>

      {isCoach && (
        <form action={createOpening.bind(null, id)} className="card space-y-2">
          <h2 className="font-bold">Post an opening</h2>
          <select name="kind" className="input">
            {Object.entries(OPENING_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <div className="flex flex-wrap gap-2">
            {POSITIONS.map((p) => (
              <label key={p} className="chip cursor-pointer has-[:checked]:bg-pitch has-[:checked]:text-white">
                <input type="checkbox" name="positions" value={p} className="hidden" />{p}
              </label>
            ))}
          </div>
          <input type="date" name="event_date" className="input" />
          <textarea name="details" rows={3} placeholder="What you're looking for, tryout location, etc." className="input" />
          <button className="btn">Post opening</button>
        </form>
      )}

      <h2 className="text-lg font-bold">Openings</h2>
      {!openings?.length && <p className="text-sm text-neutral-500">No openings right now.</p>}
      {openings?.map((o) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const forThis = (interests ?? []).filter((i: any) => i.opening_id === o.id) as any[];
        return (
          <div key={o.id} className={`card space-y-2 ${o.is_open ? "" : "opacity-60"}`}>
            <div className="flex items-center justify-between">
              <span className="font-semibold">{OPENING_KIND_LABEL[o.kind]}{o.is_open ? "" : " (closed)"}</span>
              {o.event_date && <span className="chip">📅 {o.event_date}</span>}
            </div>
            <div className="flex flex-wrap gap-1">{o.positions.map((p: string) => <span key={p} className="chip">{p}</span>)}</div>
            {o.details && <p className="whitespace-pre-line text-sm">{o.details}</p>}

            {isCoach && o.is_open && (
              <form action={closeOpening.bind(null, o.id, id)}><button className="text-xs text-neutral-500 underline">Close opening</button></form>
            )}

            {isCoach && forThis.map((i) => (
              <div key={i.id} className="rounded-lg border border-neutral-200 p-3 text-sm">
                <Link href={`/athletes/${i.athlete.id}`} className="font-semibold underline">{athleteName(i.athlete)}</Link>{" "}
                <span className="text-neutral-500">{ageGroup(i.athlete.birth_year)} · {LEVEL_LABEL[i.athlete.level]} · {i.athlete.positions.join(", ")}</span>
                <p className="text-neutral-500">From {i.sender?.display_name}</p>
                {i.note && <p className="mt-1">“{i.note}”</p>}
                <form action={replyInterest.bind(null, i.id, id)} className="mt-2 space-y-2">
                  <textarea name="coach_reply" defaultValue={i.coach_reply ?? ""} rows={2} placeholder="Reply to the family (tryout time, next steps…)" className="input" />
                  <div className="flex gap-2">
                    <button name="status" value="invited" className="btn">Invite</button>
                    <button name="status" value="declined" className="btn-ghost">Decline</button>
                    <span className="self-center text-xs text-neutral-500">Status: {i.status}</span>
                  </div>
                </form>
              </div>
            ))}

            {!isCoach && o.is_open && user && myAthletes && myAthletes.length > 0 && (
              forThis.length > 0 ? (
                forThis.map((i) => (
                  <div key={i.id} className="rounded-lg bg-green-50 p-3 text-sm">
                    Interest sent for {athleteName(i.athlete)} · <strong>{i.status}</strong>
                    {i.coach_reply && <p className="mt-1">Coach: “{i.coach_reply}”</p>}
                  </div>
                ))
              ) : (
                <form action={sendInterest.bind(null, o.id, id)} className="space-y-2 border-t border-neutral-100 pt-2">
                  <select name="athlete_id" className="input">
                    {myAthletes.map((a) => <option key={a.id} value={a.id}>{athleteName(a)}</option>)}
                  </select>
                  <textarea name="note" rows={2} maxLength={1000} placeholder="Quick note to the coach (optional)" className="input" />
                  <button className="btn">I&apos;m interested</button>
                  <p className="text-xs text-neutral-500">The coach will also be able to see this player&apos;s private clips.</p>
                </form>
              )
            )}
            {!user && o.is_open && <Link href="/login" className="btn-ghost">Sign in to express interest</Link>}
          </div>
        );
      })}
    </div>
  );
}
