import Submit from "@/components/Submit";
import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import GradYearField from "@/components/GradYearField";
import { createAthlete } from "@/app/actions";
import { ageGroup, GENDERS, LEVELS, LEVEL_LABEL, POSITIONS } from "@/lib/constants";

export const dynamic = "force-dynamic";
const GENDER: Record<string, string> = { boys: "Boys teams", girls: "Girls teams", coed: "Coed teams" };

export default async function NewAthlete() {
  const { user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");
  if (profile.role === "coach") redirect("/teams/new");
  const isParent = profile.role === "parent";
  const thisYear = new Date().getFullYear();

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="display-lg">{isParent ? "Add your player" : "Make your player card"}</h1>
      <p className="mt-2 text-ink-soft">Only the first name and last initial are public. We never ask for a full name, school or address.</p>
      <form action={createAthlete} className="mt-6 space-y-5">
        <div className="grid grid-cols-[1fr_96px] gap-3">
          <label className="block"><span className="label">First name</span><input name="first_name" required maxLength={30} autoCapitalize="words" defaultValue={isParent ? "" : (profile.display_name ?? "").trim().split(/\s+/)[0]} className="input" /></label>
          <label className="block"><span className="label">Last initial</span><input name="last_initial" required maxLength={1} autoCapitalize="characters" defaultValue={isParent ? "" : ((profile.display_name ?? "").trim().split(/\s+/)[1] ?? "").charAt(0).toUpperCase()} className="input text-center uppercase" /></label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">Birth year</span>
            <select name="birth_year" required defaultValue={thisYear - 10} className="input">
              {Array.from({ length: 16 }, (_, i) => thisYear - 4 - i).map((y) => <option key={y} value={y}>{y} ({ageGroup(y)})</option>)}
            </select>
          </label>
          <label className="block"><span className="label">Plays on</span>
            <select name="gender" required className="input">{GENDERS.map((g) => <option key={g} value={g}>{GENDER[g]}</option>)}</select>
          </label>
        </div>
        <GradYearField />
        <label className="block"><span className="label">Current level</span>
          <select name="level" className="input">{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}</select>
        </label>
        <fieldset>
          <legend className="label">Positions</legend>
          <div className="flex flex-wrap gap-2">
            {POSITIONS.map((p) => <label key={p} className="pick"><input type="checkbox" name="positions" value={p} className="sr-only" />{p}</label>)}
          </div>
        </fieldset>
        <label className="block"><span className="label">Town</span><input name="town" defaultValue={profile.town ?? ""} className="input" /></label>
        <label className="block"><span className="label">Short bio</span>
          <textarea name="bio" maxLength={500} rows={3} className="input" placeholder="Left-footed winger who loves taking players on" />
        </label>
        <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-yellow-wash p-4 text-[15px] font-semibold">
          <input type="checkbox" name="looking_for_team" className="h-5 w-5 accent-[var(--color-kit)]" /> Looking for a team right now
        </label>
        <Submit className="btn w-full py-3 text-base">Save player card</Submit>
      </form>
    </div>
  );
}
