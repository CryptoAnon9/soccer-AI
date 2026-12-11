import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { ageGroup, athleteName, OPENING_KIND_LABEL } from "@/lib/constants";
import Settings from "@/components/Settings";

export const dynamic = "force-dynamic";

export default async function MePage({ searchParams }: { searchParams: Promise<{ confirm?: string }> }) {
  const { confirm } = await searchParams;
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");

  if (profile.role === "coach") {
    const { data: teams } = await supabase.from("teams").select("id, club_name, team_name, birth_year, gender").eq("coach_id", user.id);
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-black">Hi, {profile.display_name}</h1>
        {!profile.coach_verified && (
          <p className="card bg-amber-50 text-sm text-amber-900">
            Your coach account isn&apos;t verified yet. Verified coaches get a ✅ badge. Send your club affiliation and SafeSport certificate to get verified.
          </p>
        )}
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Your teams</h2><Link href="/teams/new" className="btn">+ Add team</Link></div>
        {teams?.map((t) => (
          <Link key={t.id} href={`/teams/${t.id}`} className="card block hover:border-pitch">
            <p className="font-semibold">{t.club_name} · {t.team_name}</p>
            <p className="text-sm text-neutral-500">{t.gender} {ageGroup(t.birth_year)}</p>
          </Link>
        ))}
        <Settings userId={user.id} isAdmin={profile.is_admin} askConfirm={!!confirm} />
      </div>
    );
  }

  const [{ data: athletes }, { data: interests }] = await Promise.all([
    supabase.from("athletes").select("id, first_name, last_initial, birth_year, looking_for_team").eq("owner_id", user.id),
    supabase
      .from("interests")
      .select("id, status, coach_reply, athlete:athletes(first_name, last_initial), opening:openings(kind, team:teams(id, club_name, team_name))")
      .eq("sender_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Hi, {profile.display_name}</h1>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{profile.role === "parent" ? "Your players" : "Your player card"}</h2>
        {(profile.role === "parent" || !athletes?.length) && <Link href="/athletes/new" className="btn">+ Add player</Link>}
      </div>
      {athletes?.map((a) => (
        <Link key={a.id} href={`/athletes/${a.id}`} className="card block hover:border-pitch">
          <p className="font-semibold">{athleteName(a)} <span className="text-sm font-normal text-neutral-500">{ageGroup(a.birth_year)}</span></p>
          {a.looking_for_team && <span className="chip bg-green-100 text-green-800">Looking for a team</span>}
        </Link>
      ))}
      <h2 className="text-lg font-bold">Team interest</h2>
      {!interests?.length && <p className="text-sm text-neutral-500">Nothing sent yet. <Link href="/teams" className="text-pitch underline">Browse teams</Link>.</p>}
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {interests?.map((i: any) => (
        <Link key={i.id} href={`/teams/${i.opening.team.id}`} className="card block text-sm">
          <p><strong>{athleteName(i.athlete)}</strong> → {i.opening.team.club_name} {i.opening.team.team_name} ({OPENING_KIND_LABEL[i.opening.kind]})</p>
          <p>Status: <strong>{i.status}</strong></p>
          {i.coach_reply && <p className="mt-1 text-neutral-700">Coach: “{i.coach_reply}”</p>}
        </Link>
      ))}
      <Settings userId={user.id} isAdmin={profile.is_admin} askConfirm={!!confirm} />
    </div>
  );
}
