import { notFound } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { fetchClips } from "@/lib/clips";
import ClipCard from "@/components/ClipCard";
import AthleteControls from "@/components/AthleteControls";
import { ageGroup, athleteName, LEVEL_LABEL } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function AthletePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  const { data: a } = await supabase.from("athletes").select("*").eq("id", id).maybeSingle();
  if (!a) notFound();

  const [{ count: followers }, { data: myFollow }, clips] = await Promise.all([
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("athlete_id", id),
    user
      ? supabase.from("follows").select("athlete_id").eq("athlete_id", id).eq("follower_id", user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    fetchClips(supabase, user?.id ?? null, { athleteId: id }),
  ]);
  const isOwner = user?.id === a.owner_id;

  return (
    <div className="space-y-4">
      <section className="card space-y-2">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-black">{athleteName(a)}</h1>
            <p className="text-sm text-neutral-500">{[a.town, `${a.gender} ${ageGroup(a.birth_year)}`].filter(Boolean).join(" · ")}</p>
          </div>
          {a.looking_for_team && <span className="chip bg-green-100 text-green-800">Looking for a team</span>}
        </div>
        <div className="flex flex-wrap gap-1">
          <span className="chip">{LEVEL_LABEL[a.level]}</span>
          {a.positions.map((p: string) => <span key={p} className="chip">{p}</span>)}
        </div>
        {a.bio && <p className="text-sm">{a.bio}</p>}
        <p className="text-sm text-neutral-500">{followers ?? 0} followers · {clips.length} clips</p>
        <AthleteControls
          athleteId={id}
          isOwner={isOwner}
          signedIn={!!user}
          following={!!myFollow}
          lookingForTeam={a.looking_for_team}
          commentsEnabled={a.comments_enabled}
        />
      </section>
      {clips.map((c) => <ClipCard key={c.id} clip={c} me={user?.id ?? null} />)}
    </div>
  );
}
