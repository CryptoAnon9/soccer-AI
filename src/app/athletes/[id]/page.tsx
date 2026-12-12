import { notFound } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { fetchClips } from "@/lib/clips";
import ClipCard from "@/components/ClipCard";
import AthleteControls from "@/components/AthleteControls";
import PlayerSticker from "@/components/PlayerSticker";
import ShareButton from "@/components/ShareButton";
import { athleteName } from "@/lib/constants";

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
    <div className="grid gap-10 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-8 lg:self-start">
        <div className="mx-auto max-w-[320px] space-y-5">
          <PlayerSticker a={a} />
          <div className="flex justify-center gap-8 text-center">
            <p><span className="num block text-3xl leading-none">{clips.length}</span><span className="text-sm text-ink-soft">{clips.length === 1 ? "clip" : "clips"}</span></p>
            <p><span className="num block text-3xl leading-none">{followers ?? 0}</span><span className="text-sm text-ink-soft">followers</span></p>
          </div>
          {a.bio && <p className="text-center text-[15px]">{a.bio}</p>}
          <div className="flex justify-center"><ShareButton variant="button" path={`/athletes/${id}`} title={`${athleteName(a)} on Pitchside`} /></div>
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
      <section aria-label="Clips" className="space-y-12">
        {clips.length === 0 ? (
          <div className="panel mx-auto max-w-[460px] px-6 py-14 text-center">
            <p className="display-sm">No clips yet</p>
            <p className="mt-1 text-ink-soft">{isOwner ? "Post a highlight and it shows up here and in the feed." : "Highlights will show up here."}</p>
          </div>
        ) : (
          clips.map((c) => <ClipCard key={c.id} clip={c} me={user?.id ?? null} />)
        )}
      </section>
    </div>
  );
}
