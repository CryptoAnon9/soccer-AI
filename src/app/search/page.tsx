import Link from "next/link";
import { Search } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { ageGroup, athleteName, LEVEL_LABEL } from "@/lib/constants";

export const dynamic = "force-dynamic";
const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q: raw = "" } = await searchParams;
  const q = raw.replace(/[,()%*\\]/g, " ").trim().slice(0, 60);
  const { supabase } = await getSessionProfile();

  let players: { id: string; first_name: string; last_initial: string; birth_year: number; gender: string; level: string; town: string | null }[] = [];
  let teams: { id: string; club_name: string; team_name: string; birth_year: number; gender: string; level: string; town: string }[] = [];
  if (q.length >= 2) {
    const like = `%${q}%`;
    const [p, t] = await Promise.all([
      supabase.from("athletes").select("id, first_name, last_initial, birth_year, gender, level, town").or(`first_name.ilike.${like},town.ilike.${like}`).limit(20),
      supabase.from("teams").select("id, club_name, team_name, birth_year, gender, level, town").or(`club_name.ilike.${like},team_name.ilike.${like},town.ilike.${like},league.ilike.${like}`).limit(20),
    ]);
    players = p.data ?? [];
    teams = t.data ?? [];
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="display-lg">Search</h1>
      <form className="relative">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft" />
        <input name="q" defaultValue={raw} autoFocus placeholder="Players, teams, clubs or towns" aria-label="Search" className="input rounded-full py-3 pl-11" />
      </form>

      {q.length >= 2 && players.length === 0 && teams.length === 0 && (
        <p className="text-ink-soft">No players or teams match &ldquo;{q}&rdquo;. Try a town or club name.</p>
      )}

      {teams.length > 0 && (
        <section className="space-y-2">
          <h2 className="display-sm">Teams</h2>
          <div className="panel overflow-hidden">
            {teams.map((t) => (
              <Link key={t.id} href={`/teams/${t.id}`} className="row flex items-center gap-4 p-3.5 hover:bg-field/60 active:bg-field">
                <span className="flex w-14 flex-col items-center rounded-xl bg-ink py-1.5 text-white"><span className="num text-2xl leading-none">{ageGroup(t.birth_year)}</span><span className="text-[10px] font-semibold text-white/70">{GENDER[t.gender]}</span></span>
                <span className="min-w-0"><span className="block font-bold">{t.club_name} {t.team_name}</span><span className="text-sm text-ink-soft">{(LEVEL_LABEL[t.level] ?? "").replace(/ \(.*\)/, "")} · {t.town}</span></span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {players.length > 0 && (
        <section className="space-y-2">
          <h2 className="display-sm">Players</h2>
          <div className="panel overflow-hidden">
            {players.map((a) => (
              <Link key={a.id} href={`/athletes/${a.id}`} className="row flex items-center gap-4 p-3.5 hover:bg-field/60 active:bg-field">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-kit font-display text-lg font-extrabold text-white">{ageGroup(a.birth_year)}</span>
                <span className="min-w-0"><span className="block font-bold">{athleteName(a)}</span><span className="text-sm text-ink-soft">{GENDER[a.gender]} · {(LEVEL_LABEL[a.level] ?? "").replace(/ \(.*\)/, "")}{a.town ? ` · ${a.town}` : ""}</span></span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
