import Link from "next/link";
import { getSessionProfile } from "@/lib/supabase/server";
import { ageGroup, GENDERS, LEVELS, LEVEL_LABEL, OPENING_KIND_LABEL } from "@/lib/constants";

export const dynamic = "force-dynamic";

type Search = { birth_year?: string; gender?: string; level?: string; town?: string; kind?: string };

export default async function TeamsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase, profile } = await getSessionProfile();

  let q = supabase
    .from("openings")
    .select("id, kind, positions, details, event_date, team:teams!inner(id, club_name, team_name, birth_year, gender, level, town, league)")
    .eq("is_open", true)
    .order("created_at", { ascending: false })
    .limit(50);
  if (sp.birth_year) q = q.eq("team.birth_year", Number(sp.birth_year));
  if (sp.gender) q = q.eq("team.gender", sp.gender);
  if (sp.level) q = q.eq("team.level", sp.level);
  if (sp.town) q = q.ilike("team.town", `%${sp.town}%`);
  if (sp.kind) q = q.eq("kind", sp.kind);
  const { data: openings } = await q;
  const thisYear = new Date().getFullYear();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">Find a team</h1>
        {profile?.role === "coach" && <Link href="/teams/new" className="btn">+ Add team</Link>}
      </div>
      <form className="card grid grid-cols-2 gap-2 sm:grid-cols-3">
        <select name="birth_year" defaultValue={sp.birth_year ?? ""} className="input">
          <option value="">Any birth year</option>
          {Array.from({ length: 16 }, (_, i) => thisYear - 4 - i).map((y) => <option key={y} value={y}>{y} ({ageGroup(y)})</option>)}
        </select>
        <select name="gender" defaultValue={sp.gender ?? ""} className="input">
          <option value="">Boys / girls</option>
          {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <select name="level" defaultValue={sp.level ?? ""} className="input">
          <option value="">Any level</option>
          {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
        </select>
        <select name="kind" defaultValue={sp.kind ?? ""} className="input">
          <option value="">Any opening</option>
          {Object.entries(OPENING_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input name="town" defaultValue={sp.town ?? ""} placeholder="Town" className="input" />
        <button className="btn">Search</button>
      </form>

      <Link href="/match" className="card block border-pitch/30 bg-green-50 text-sm">
        ✨ <strong>Not sure what fits?</strong> Tell our AI about your player and get ranked matches with reasons.
      </Link>

      {!openings?.length ? (
        <p className="py-10 text-center text-neutral-500">No open spots match those filters yet.</p>
      ) : (
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        openings.map((o: any) => (
          <Link key={o.id} href={`/teams/${o.team.id}`} className="card block hover:border-pitch">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold">{o.team.club_name} · {o.team.team_name}</p>
                <p className="text-sm text-neutral-500">
                  {o.team.gender} {ageGroup(o.team.birth_year)} ({o.team.birth_year}) · {o.team.town}
                  {o.team.league ? ` · ${o.team.league}` : ""}
                </p>
              </div>
              <span className="chip bg-green-100 text-green-800">{OPENING_KIND_LABEL[o.kind]}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              <span className="chip">{LEVEL_LABEL[o.team.level]}</span>
              {o.positions.map((p: string) => <span key={p} className="chip">{p}</span>)}
              {o.event_date && <span className="chip">📅 {o.event_date}</span>}
            </div>
            {o.details && <p className="mt-2 line-clamp-2 text-sm text-neutral-700">{o.details}</p>}
          </Link>
        ))
      )}
    </div>
  );
}
