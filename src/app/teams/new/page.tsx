import Submit from "@/components/Submit";
import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { createTeam } from "@/app/actions";
import { ageGroup, GENDERS, LEVELS, LEVEL_LABEL } from "@/lib/constants";

export const dynamic = "force-dynamic";
const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };

export default async function NewTeam() {
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");
  if (profile.role !== "coach") redirect("/upload");
  const thisYear = new Date().getFullYear();
  const [{ data: owned }, { data: member }] = await Promise.all([
    supabase.from("clubs").select("id, name").eq("owner_id", user!.id),
    supabase.from("club_members").select("club:clubs(id, name)").eq("user_id", user!.id).eq("status", "active"),
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const clubs = [...(owned ?? []), ...((member ?? []).map((m: any) => m.club).filter(Boolean))] as { id: string; name: string }[];

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="display-lg">Add a team</h1>
      <p className="mt-2 text-ink-soft">After this you can post open spots, tryouts and guest-player calls.</p>
      <form action={createTeam} className="mt-6 space-y-5">
        {clubs.length > 0 && (
          <label className="block"><span className="label">Club page</span>
            <select name="club_id" className="input"><option value="">Don&apos;t link to a club page</option>{clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </label>
        )}
        <label className="block"><span className="label">Club</span><input name="club_name" required placeholder="South Huntington SC" className="input" /></label>
        <label className="block"><span className="label">Team name</span><input name="team_name" required placeholder="2014 Boys Blue" className="input" /></label>
        <div className="grid grid-cols-3 gap-3">
          <label className="block"><span className="label">Birth year</span>
            <select name="birth_year" defaultValue={thisYear - 10} className="input">{Array.from({ length: 16 }, (_, i) => thisYear - 4 - i).map((y) => <option key={y} value={y}>{y} ({ageGroup(y)})</option>)}</select>
          </label>
          <label className="block"><span className="label">Team</span>
            <select name="gender" className="input">{GENDERS.map((g) => <option key={g} value={g}>{GENDER[g]}</option>)}</select>
          </label>
          <label className="block"><span className="label">Level</span>
            <select name="level" defaultValue="travel" className="input">{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l].replace(/ \(.*\)/, "")}</option>)}</select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">League</span><input name="league" placeholder="LIJSL" className="input" /></label>
          <label className="block"><span className="label">Town</span><input name="town" required defaultValue={profile.town ?? ""} className="input" /></label>
        </div>
        <label className="block"><span className="label">Practice schedule</span><input name="practice_schedule" placeholder="Tue and Thu, 6 to 7:30pm" className="input" /></label>
        <label className="block"><span className="label">Annual cost</span><input name="annual_cost" placeholder="$1,800 including uniform" className="input" /></label>
        <label className="block"><span className="label">About the team</span>
          <textarea name="description" rows={4} maxLength={2000} placeholder="Coaching style, playing time, tournaments you enter" className="input" />
        </label>
        <Submit className="btn w-full py-3 text-base">Create team</Submit>
      </form>
    </div>
  );
}
