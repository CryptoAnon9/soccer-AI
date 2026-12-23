import Link from "next/link";
import { redirect } from "next/navigation";
import { Bookmark, ChevronRight, Plus, Send } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { ageGroup, athleteName, OPENING_KIND_LABEL } from "@/lib/constants";
import Settings from "@/components/Settings";
import PlayerSticker from "@/components/PlayerSticker";
import { CollegeCoachCard, ParentLinkCard } from "@/components/RecruitingCards";
import { Suspense } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import GetSetUp from "@/components/GetSetUp";
import { setupSteps } from "@/lib/setupSteps";

export const dynamic = "force-dynamic";
const STATUS: Record<string, string> = { sent: "Waiting for coach", invited: "Invited", declined: "Not this time" };
const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };

async function SetupChecklist({ supabase, user, profile }: { supabase: SupabaseClient; user: { id: string }; profile: { role: string; created_at?: string | null } }) {
  const steps = await setupSteps(supabase, user, profile);
  return steps ? <GetSetUp userId={user.id} steps={steps} /> : null;
}

export default async function MePage({ searchParams }: { searchParams: Promise<{ confirm?: string; msg?: string; err?: string }> }) {
  const { confirm, msg, err } = await searchParams;
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");
  // Streams in after the page so the extra lookups never hold it up.
  const setup = <Suspense fallback={null}><SetupChecklist supabase={supabase} user={user} profile={profile} /></Suspense>;
  // Clips a coach sent that are waiting on this family (migration 0024; before it this is just 0).
  const { count: offersWaiting } = profile.role === "coach"
    ? { count: 0 }
    : await supabase.from("clip_offers").select("id", { count: "exact", head: true }).eq("status", "pending");

  const header = (
    <div>
      <h1 className="display-lg">{profile.display_name}</h1>
      <p className="mt-1 text-ink-soft">{profile.role === "coach" ? "Coach" : profile.role === "parent" ? "Parent" : "Player"}{profile.town ? `, ${profile.town}` : ""}</p>
      {!!offersWaiting && (
        <Link href="/offers" className="mt-4 flex items-center gap-3 rounded-2xl bg-ink p-4 font-semibold text-white transition-colors hover:bg-kit-deep">
          <Send size={20} className="text-brand" /> <span className="flex-1">{offersWaiting === 1 ? "A coach sent you a clip to review" : `Coaches sent you ${offersWaiting} clips to review`}</span> <ChevronRight size={18} />
        </Link>
      )}
      <Link href="/saved" className="panel mt-4 flex items-center gap-3 p-4 font-semibold transition-colors hover:bg-field/60 active:bg-field">
        <Bookmark size={20} className="text-ink-soft" /> <span className="flex-1">Saved clips</span> <ChevronRight size={18} className="text-ink-soft" />
      </Link>
    </div>
  );

  if (profile.role === "coach") {
    const { data: teams } = await supabase.from("teams").select("id, club_name, team_name, birth_year, gender").eq("coach_id", user.id);
    return (
      <div className="mx-auto max-w-3xl space-y-8">
        {header}
        {!profile.coach_verified && (
          <p className="notice">Your coach account isn&apos;t verified yet. Email your club affiliation and a current SafeSport certificate to support to get the verified badge.</p>
        )}
        <CollegeCoachCard profile={profile} msg={msg} err={err} />
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="display-md">Your teams</h2>
            <Link href="/teams/new" className="btn"><Plus size={18} /> Add team</Link>
          </div>
          {teams?.length ? (
            <div className="panel overflow-hidden">
              {teams.map((t) => (
                <Link key={t.id} href={`/teams/${t.id}`} className="row flex items-center gap-4 p-4 hover:bg-field/60">
                  <span className="flex w-14 flex-col items-center rounded-xl bg-ink py-1.5 text-white"><span className="num text-2xl leading-none">{ageGroup(t.birth_year)}</span><span className="text-[10px] font-semibold text-white/70">{GENDER[t.gender]}</span></span>
                  <span className="font-bold">{t.club_name} {t.team_name}</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-ink-soft">Add your first team, then post open spots and tryouts.</p>
          )}
        </section>
        {setup}
        <Settings userId={user.id} isAdmin={profile.is_admin} isCoach={profile.role === "coach"} askConfirm={!!confirm} />
      </div>
    );
  }

  const [{ data: athletes }, { data: interests }] = await Promise.all([
    supabase.from("athletes").select("id, first_name, last_initial, birth_year, gender, level, positions, town, looking_for_team").eq("owner_id", user.id),
    supabase
      .from("interests")
      .select("id, status, coach_reply, athlete:athletes(first_name, last_initial), opening:openings(kind, team:teams(id, club_name, team_name))")
      .eq("sender_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      {header}
      <ParentLinkCard supabase={supabase} role={profile.role === "player" ? "player" : "parent"} msg={msg} err={err} />
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="display-md">{profile.role === "parent" ? "Your players" : "Your player card"}</h2>
          {(profile.role === "parent" || !athletes?.length) && <Link href="/athletes/new" className="btn"><Plus size={18} /> Add player</Link>}
        </div>
        {athletes?.length ? (
          <div className="grid gap-6 sm:grid-cols-2">
            {athletes.map((a) => (
              <Link key={a.id} href={`/athletes/${a.id}`} className="block transition-transform hover:-translate-y-0.5">
                <PlayerSticker a={a} size="sm" />
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-ink-soft">Add a player card to post clips and contact teams.</p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="display-md">Teams you&apos;ve contacted</h2>
        {!interests?.length ? (
          <p className="text-ink-soft">Nothing yet. <Link href="/teams" className="font-semibold text-kit">Find open spots</Link></p>
        ) : (
          <div className="panel overflow-hidden">
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {interests.map((i: any) => (
              <Link key={i.id} href={`/teams/${i.opening?.team?.id}`} className="row block p-4 hover:bg-field/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">{i.opening?.team?.club_name} {i.opening?.team?.team_name}</p>
                  <span className={i.status === "invited" ? "chip-yellow" : "chip"}>{STATUS[i.status]}</span>
                </div>
                <p className="text-sm text-ink-soft">{athleteName(i.athlete)}, {OPENING_KIND_LABEL[i.opening?.kind]?.toLowerCase()}</p>
                {i.coach_reply && <p className="mt-1.5 text-[15px]">Coach: &ldquo;{i.coach_reply}&rdquo;</p>}
              </Link>
            ))}
          </div>
        )}
      </section>
      {setup}
      <Settings userId={user.id} isAdmin={profile.is_admin} askConfirm={!!confirm} />
    </div>
  );
}
