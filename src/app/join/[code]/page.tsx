import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, Trophy, Users } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { ageGroup, athleteName, LEVEL_LABEL } from "@/lib/constants";
import JoinTeamForm, { RememberInvite } from "@/components/JoinTeamForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Join your team · Wazza", robots: { index: false } };

const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };

type InviteTeam = { id: string; club_name: string; team_name: string; birth_year: number; gender: string; level: string; town: string; league: string | null; coach_name: string; player_count: number };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code).trim().toUpperCase();
  const { supabase, user, profile } = await getSessionProfile();
  const { data } = await supabase.rpc("team_by_invite", { p_code: code });
  const team = ((data ?? []) as InviteTeam[])[0];

  if (!team) {
    return (
      <div className="mx-auto max-w-md space-y-4 pt-6 text-center">
        <h1 className="display-lg">This link doesn&apos;t work</h1>
        <p className="text-ink-soft">The coach may have reset it. Ask them for the new link or QR code.</p>
        <Link href="/" className="btn">Go to Wazza</Link>
      </div>
    );
  }

  const here = `/join/${code}`;
  let body: React.ReactNode;

  if (!user) {
    body = (
      <div className="space-y-3">
        <RememberInvite code={code} />
        <Link href={`/login?mode=signup&next=${encodeURIComponent(here)}`} className="btn w-full py-3 text-base">Create a free account to join</Link>
        <Link href={`/login?next=${encodeURIComponent(here)}`} className="btn-ghost w-full py-3 text-base">I already have an account</Link>
        <p className="text-center text-sm text-ink-soft">Parents sign up for players under 13.</p>
      </div>
    );
  } else if (!profile) {
    body = (
      <div className="space-y-3">
        <RememberInvite code={code} />
        <p className="text-ink-soft">Finish setting up your account, then add your player. You&apos;ll come right back here.</p>
        <Link href="/onboarding" className="btn w-full py-3 text-base">Finish setting up</Link>
      </div>
    );
  } else if (profile.role === "coach") {
    body = (
      <p className="notice">
        This link is for families. Coach accounts can&apos;t join a team as a player. Share it with your team&apos;s parents, or post the QR code at practice.
      </p>
    );
  } else {
    // Your own player cards, plus the cards of teens who linked you as their parent.
    const { data: links } = await supabase.from("guardian_links").select("player_id").eq("parent_id", user.id).eq("status", "accepted");
    const owners = [user.id, ...((links ?? []).map((l) => l.player_id as string))];
    const { data: cards } = await supabase.from("athletes").select("id, first_name, last_initial, birth_year, positions").in("owner_id", owners).order("first_name");
    const ids = (cards ?? []).map((c) => c.id);
    const { data: already } = ids.length
      ? await supabase.from("team_players").select("athlete_id").eq("team_id", team.id).in("athlete_id", ids)
      : { data: [] as { athlete_id: string }[] };
    const onTeam = new Set((already ?? []).map((r) => r.athlete_id));

    body = !cards?.length ? (
      <div className="space-y-3">
        <RememberInvite code={code} />
        <p className="text-ink-soft">First, add your player. It takes a minute, and you&apos;ll come right back here to join.</p>
        <Link href="/athletes/new" className="btn w-full py-3 text-base">Add your player</Link>
      </div>
    ) : (
      <JoinTeamForm
        code={code}
        teamName={team.team_name}
        players={cards.map((c) => ({
          id: c.id,
          name: athleteName(c),
          sub: [ageGroup(c.birth_year), c.positions?.slice(0, 2).join("/")].filter(Boolean).join(" · "),
          onTeam: onTeam.has(c.id),
        }))}
      />
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-6 pt-2">
      <p className="text-center font-semibold text-ink-soft">You&apos;re invited to join</p>
      <section className="panel overflow-hidden">
        <div className="flex items-center gap-4 p-5">
          <div className="flex w-20 shrink-0 flex-col items-center justify-center rounded-2xl bg-ink py-3 text-white">
            <span className="num text-4xl leading-none">{ageGroup(team.birth_year)}</span>
            <span className="mt-1 text-[11px] font-semibold text-white/70">{GENDER[team.gender]} {team.birth_year}</span>
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink-soft">{team.club_name}</p>
            <h1 className="display-md break-words leading-tight">{team.team_name}</h1>
            <p className="mt-1 text-sm text-ink-soft">{LEVEL_LABEL[team.level]?.replace(/ \(.*\)/, "")} · Coach {team.coach_name}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1.5 border-t border-line px-5 py-3 text-sm text-ink-soft">
          <span className="inline-flex items-center gap-1.5"><MapPin size={15} /> {team.town}</span>
          {team.league && <span className="inline-flex items-center gap-1.5"><Trophy size={15} /> {team.league}</span>}
          <span className="inline-flex items-center gap-1.5"><Users size={15} /> {team.player_count === 0 ? "Be the first to join" : `${team.player_count} ${team.player_count === 1 ? "player" : "players"} on the team`}</span>
        </div>
      </section>
      {body}
      <p className="text-center text-xs leading-relaxed text-ink-soft">
        Joining puts your player on the team&apos;s roster, which only the coach and families on the team can see. The coach can message you, and you&apos;ll get team updates.
      </p>
    </div>
  );
}
