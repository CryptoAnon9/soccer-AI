import Link from "next/link";
import { ageGroup, LEVEL_LABEL, OPENING_KIND_LABEL } from "@/lib/constants";

export type FixtureOpening = {
  id: string;
  kind: string;
  positions: string[];
  details?: string | null;
  event_date?: string | null;
  team: { id: string; club_name: string; team_name: string; birth_year: number; gender: string; level: string; town: string; league?: string | null };
};

const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };

function shortDate(d: string) {
  return new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/** One line on the fixture board: age-group block, team, what's open. */
export default function FixtureRow({ o, compact = false }: { o: FixtureOpening; compact?: boolean }) {
  const t = o.team;
  return (
    <Link href={`/teams/${t.id}`} className="row group flex items-stretch gap-4 p-3 transition-colors duration-100 hover:bg-field/60 active:bg-field sm:p-4">
      <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-ink py-2 text-white">
        <span className="num text-[28px] leading-none">{ageGroup(t.birth_year)}</span>
        <span className="mt-0.5 text-[11px] font-semibold text-white/70">{GENDER[t.gender]} {t.birth_year}</span>
      </div>
      <div className="min-w-0 flex-1 py-0.5">
        <p className="truncate font-bold leading-snug group-hover:text-kit">{t.club_name} {t.team_name}</p>
        <p className="truncate text-sm text-ink-soft">
          {LEVEL_LABEL[t.level]?.replace(/ \(.*\)/, "")} · {t.town}{t.league ? ` · ${t.league}` : ""}
        </p>
        {!compact && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {o.positions.map((p) => <span key={p} className="chip">{p}</span>)}
            {o.event_date && <span className="text-xs font-semibold text-ink-soft">{shortDate(o.event_date)}</span>}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-start pt-0.5">
        <span className="chip-yellow">{OPENING_KIND_LABEL[o.kind]}</span>
      </div>
    </Link>
  );
}
