import Submit from "@/components/Submit";
import { notFound, redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import GradYearField from "@/components/GradYearField";
import { updateAthlete } from "@/app/actions";
import { ageGroup, GENDERS, LEVELS, LEVEL_LABEL, POSITIONS } from "@/lib/constants";

export const dynamic = "force-dynamic";
const GENDER: Record<string, string> = { boys: "Boys teams", girls: "Girls teams", coed: "Coed teams" };

export default async function EditAthlete({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase, user } = await getSessionProfile();
  if (!user) redirect("/login");
  const { data: a } = await supabase.from("athletes").select("*").eq("id", id).maybeSingle();
  if (!a) notFound();
  if (a.owner_id !== user.id) redirect(`/athletes/${id}`);
  const thisYear = new Date().getFullYear();
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="display-lg">Edit player card</h1>
      {error && <p className="notice-red mt-4">{error}</p>}
      <form action={updateAthlete.bind(null, id)} className="mt-6 space-y-5">
        <div className="grid grid-cols-[1fr_96px] gap-3">
          <label className="block"><span className="label">First name</span><input name="first_name" defaultValue={a.first_name} required maxLength={30} className="input" /></label>
          <label className="block"><span className="label">Last initial</span><input name="last_initial" defaultValue={a.last_initial} required maxLength={1} className="input text-center uppercase" /></label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">Birth year</span>
            <select name="birth_year" defaultValue={a.birth_year} className="input">{Array.from({ length: 18 }, (_, i) => thisYear - 3 - i).map((y) => <option key={y} value={y}>{y} ({ageGroup(y)})</option>)}</select>
          </label>
          <label className="block"><span className="label">Plays on</span>
            <select name="gender" defaultValue={a.gender} className="input">{GENDERS.map((g) => <option key={g} value={g}>{GENDER[g]}</option>)}</select>
          </label>
        </div>
        <GradYearField value={a.grad_year} />
        <label className="block"><span className="label">Current level</span>
          <select name="level" defaultValue={a.level} className="input">{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}</select>
        </label>
        <fieldset>
          <legend className="label">Positions</legend>
          <div className="flex flex-wrap gap-2">
            {POSITIONS.map((p) => <label key={p} className="pick"><input type="checkbox" name="positions" value={p} defaultChecked={a.positions.includes(p)} className="sr-only" />{p}</label>)}
          </div>
        </fieldset>
        <label className="block"><span className="label">Town</span><input name="town" defaultValue={a.town ?? ""} className="input" /></label>
        <label className="block"><span className="label">Short bio</span><textarea name="bio" defaultValue={a.bio ?? ""} maxLength={500} rows={3} className="input" /></label>
        <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-yellow-wash p-4 text-[15px] font-semibold">
          <input type="checkbox" name="looking_for_team" defaultChecked={a.looking_for_team} className="h-5 w-5 accent-[var(--color-kit)]" /> Looking for a team right now
        </label>
        <Submit className="btn w-full py-3 text-base">Save changes</Submit>
      </form>
    </div>
  );
}
