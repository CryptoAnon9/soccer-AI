import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import UploadForm from "@/components/UploadForm";
import { athleteName } from "@/lib/constants";
import { activeChallenge } from "@/lib/challenges";

export const dynamic = "force-dynamic";

export default async function UploadPage({ searchParams }: { searchParams: Promise<{ athlete?: string; challenge?: string; team?: string; to?: string }> }) {
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");
  const { athlete, challenge: wanted, team, to } = await searchParams;

  // Coaches post for their team: a team clip, or a clip sent to one player's family to approve.
  if (profile.role === "coach") {
    const { data: teams } = await supabase.from("teams").select("id, club_name, team_name").eq("coach_id", user.id).order("created_at");
    if (!teams?.length) redirect("/teams/new");
    const { data: roster } = await supabase
      .from("team_players")
      .select("team_id, athlete:athletes(id, first_name, last_initial)")
      .in("team_id", teams.map((t) => t.id));
    return (
      <div className="mx-auto max-w-lg">
        <h1 className="display-lg">Post a clip</h1>
        <p className="mb-6 mt-2 text-ink-soft">Post it for the whole team, or send it to one player&apos;s family. Every clip gets an automatic safety check.</p>
        <UploadForm
          userId={user.id}
          athletes={[]}
          coach={{
            verified: !!profile.coach_verified,
            defaultTeam: teams.some((t) => t.id === team) ? team : undefined,
            defaultSendTo: to,
            teams: teams.map((t) => ({
              id: t.id,
              name: `${t.club_name} ${t.team_name}`,
              roster: (roster ?? [])
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .filter((r: any) => r.team_id === t.id && r.athlete)
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .map((r: any) => ({ id: r.athlete.id as string, name: athleteName(r.athlete) }))
                .sort((x, y) => x.name.localeCompare(y.name)),
            })),
          }}
        />
      </div>
    );
  }

  const { data: athletes } = await supabase.from("athletes").select("id, first_name, last_initial").eq("owner_id", user.id);
  if (!athletes?.length) redirect("/athletes/new");
  const challenge = await activeChallenge(supabase);

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="display-lg">Post a highlight</h1>
      <p className="mb-6 mt-2 text-ink-soft">Up to 60 seconds. Every clip gets an automatic safety check before it goes live.</p>
      <UploadForm
        userId={user.id}
        athletes={athletes.map((a) => ({ id: a.id, name: athleteName(a) }))}
        defaultAthlete={athlete}
        challenge={challenge ? { id: challenge.id, title: challenge.title } : null}
        enterChallenge={!!challenge && wanted === challenge.id}
      />
    </div>
  );
}
