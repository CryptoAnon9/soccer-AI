import Submit from "@/components/Submit";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getSessionProfile } from "@/lib/supabase/server";
import { updateTeam } from "@/app/actions";
import { ageGroup, GENDERS, LEVELS, LEVEL_LABEL } from "@/lib/constants";

export const dynamic = "force-dynamic";
const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };

export default async function EditTeam({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase, user } = await getSessionProfile();
  if (!user) redirect("/login");
  const { data: t } = await supabase.from("teams").select("*").eq("id", id).maybeSingle();
  if (!t) notFound();
  if (t.coach_id !== user.id) redirect(`/teams/${id}`);
  // clubs this coach owns or is an approved member of
  const [{ data: owned }, { data: member }] = await Promise.all([
    supabase.from("clubs").select("id, name").eq("owner_id", user.id),
    supabase.from("club_members").select("club:clubs(id, name)").eq("user_id", user.id).eq("status", "active"),
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const clubs = [...(owned ?? []), ...((member ?? []).map((m: any) => m.club).filter(Boolean))];
  const thisYear = new Date().getFullYear();
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="display-lg">Edit team</h1>
      {error && <p className="notice-red mt-4">{error}</p>}
      <form action={updateTeam.bind(null, id)} className="mt-6 space-y-5">
        <label className="block"><span className="label">Club page</span>
          <select name="club_id" defaultValue={t.club_id ?? ""} className="input">
            <option value="">Not linked to a club page</option>
            {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <span className="hint block">Not listed? <Link href="/clubs" className="font-semibold text-kit">Find or create your club</Link>, then come back.</span>
        </label>
        <label className="block"><span className="label">Club name (shown on the team)</span><input name="club_name" defaultValue={t.club_name} required className="input" /></label>
        <label className="block"><span className="label">Team name</span><input name="team_name" defaultValue={t.team_name} required className="input" /></label>
        <div className="grid grid-cols-3 gap-3">
          <label className="block"><span className="label">Birth year</span>
            <select name="birth_year" defaultValue={t.birth_year} className="input">{Array.from({ length: 18 }, (_, i) => thisYear - 3 - i).map((y) => <option key={y} value={y}>{y} ({ageGroup(y)})</option>)}</select>
          </label>
          <label className="block"><span className="label">Team</span>
            <select name="gender" defaultValue={t.gender} className="input">{GENDERS.map((g) => <option key={g} value={g}>{GENDER[g]}</option>)}</select>
          </label>
          <label className="block"><span className="label">Level</span>
            <select name="level" defaultValue={t.level} className="input">{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l].replace(/ \(.*\)/, "")}</option>)}</select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">League</span><input name="league" defaultValue={t.league ?? ""} className="input" /></label>
          <label className="block"><span className="label">Town</span><input name="town" defaultValue={t.town} required className="input" /></label>
        </div>
        <label className="block"><span className="label">Practice schedule</span><input name="practice_schedule" defaultValue={t.practice_schedule ?? ""} className="input" /></label>
        <label className="block"><span className="label">Annual cost</span><input name="annual_cost" defaultValue={t.annual_cost ?? ""} className="input" /></label>
        <label className="block"><span className="label">About the team</span><textarea name="description" defaultValue={t.description ?? ""} rows={4} maxLength={2000} className="input" /></label>
        <Submit className="btn w-full py-3 text-base">Save changes</Submit>
      </form>
    </div>
  );
}
