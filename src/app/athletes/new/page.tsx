import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { createAthlete } from "@/app/actions";
import { GENDERS, LEVELS, LEVEL_LABEL, POSITIONS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function NewAthlete() {
  const { user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");
  if (profile.role === "coach") redirect("/teams/new");
  const isParent = profile.role === "parent";
  const thisYear = new Date().getFullYear();

  return (
    <div className="card mx-auto mt-6 max-w-md space-y-4">
      <h1 className="text-xl font-bold">{isParent ? "Add your player" : "Build your player card"}</h1>
      <p className="text-sm text-neutral-600">Only first name + last initial are shown publicly.</p>
      <form action={createAthlete} className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="label">First name</label>
            <input name="first_name" required maxLength={30} className="input" />
          </div>
          <div>
            <label className="label">Last initial</label>
            <input name="last_initial" required maxLength={1} className="input" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">Birth year</label>
            <select name="birth_year" required className="input">
              {Array.from({ length: 16 }, (_, i) => thisYear - 4 - i).map((y) => <option key={y}>{y}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Plays on</label>
            <select name="gender" required className="input">
              {GENDERS.map((g) => <option key={g} value={g}>{g[0].toUpperCase() + g.slice(1)} teams</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="label">Current level</label>
          <select name="level" className="input">
            {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
          </select>
        </div>
        <fieldset>
          <legend className="label">Positions</legend>
          <div className="flex flex-wrap gap-2">
            {POSITIONS.map((p) => (
              <label key={p} className="chip cursor-pointer has-[:checked]:bg-pitch has-[:checked]:text-white">
                <input type="checkbox" name="positions" value={p} className="hidden" />{p}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label className="label">Town</label>
          <input name="town" defaultValue={profile.town ?? ""} className="input" />
        </div>
        <div>
          <label className="label">Short bio</label>
          <textarea name="bio" maxLength={500} rows={3} className="input" placeholder="Left-footed winger, loves 1v1s…" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="looking_for_team" /> Looking for a team right now
        </label>
        <button className="btn w-full">Save player</button>
      </form>
    </div>
  );
}
