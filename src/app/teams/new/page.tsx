import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { createTeam } from "@/app/actions";
import { GENDERS, LEVELS, LEVEL_LABEL } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function NewTeam() {
  const { user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");
  if (profile.role !== "coach") redirect("/upload");
  const thisYear = new Date().getFullYear();

  return (
    <div className="card mx-auto mt-6 max-w-md space-y-4">
      <h1 className="text-xl font-bold">Add a team</h1>
      <form action={createTeam} className="space-y-3">
        <input name="club_name" required placeholder="Club (e.g. South Huntington SC)" className="input" />
        <input name="team_name" required placeholder="Team name (e.g. 2014 Boys Blue)" className="input" />
        <div className="grid grid-cols-3 gap-2">
          <select name="birth_year" className="input">
            {Array.from({ length: 16 }, (_, i) => thisYear - 4 - i).map((y) => <option key={y}>{y}</option>)}
          </select>
          <select name="gender" className="input">{GENDERS.map((g) => <option key={g}>{g}</option>)}</select>
          <select name="level" className="input">{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}</select>
        </div>
        <input name="league" placeholder="League (e.g. LIJSL)" className="input" />
        <input name="town" required defaultValue={profile.town ?? ""} placeholder="Town" className="input" />
        <input name="practice_schedule" placeholder="Practice: Tue/Thu 6–7:30pm" className="input" />
        <input name="annual_cost" placeholder="Annual cost (e.g. $1,800 incl. uniform)" className="input" />
        <textarea name="description" rows={4} maxLength={2000} placeholder="Coaching style, playing-time philosophy, tournaments…" className="input" />
        <button className="btn w-full">Create team</button>
      </form>
    </div>
  );
}
