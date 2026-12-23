import Submit from "@/components/Submit";
import Link from "next/link";
import { Sparkles, Plus } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import FixtureRow, { type FixtureOpening } from "@/components/FixtureRow";
import WebFinds from "@/components/WebFinds";
import { ageGroup, GENDERS, LEVELS, LEVEL_LABEL, OPENING_KIND_LABEL } from "@/lib/constants";

export const dynamic = "force-dynamic";

type Search = { birth_year?: string; gender?: string; level?: string; town?: string; kind?: string };
const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };

export default async function TeamsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase, user, profile } = await getSessionProfile();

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
  const { data } = await q;
  const openings = (data ?? []) as unknown as FixtureOpening[];
  const thisYear = new Date().getFullYear();
  const filtered = Object.values(sp).some(Boolean);
  // The web search uses the town you typed, or your profile's town.
  const webTown = (sp.town || profile?.town || "").trim();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display-lg">Find a team</h1>
          <p className="mt-1 text-ink-soft">Open roster spots, tryouts and guest-player calls from local clubs. Looking at college? <Link href="/colleges" className="font-semibold text-ink underline underline-offset-4">See college programs</Link>.</p>
        </div>
        {profile?.role === "coach" && <Link href="/teams/new" className="btn"><Plus size={18} /> Add team</Link>}
      </div>

      <form className="panel grid grid-cols-2 gap-3 p-4 sm:grid-cols-6">
        <label className="col-span-1 sm:col-span-2">
          <span className="label">Birth year</span>
          <select name="birth_year" defaultValue={sp.birth_year ?? ""} className="input">
            <option value="">Any</option>
            {Array.from({ length: 16 }, (_, i) => thisYear - 4 - i).map((y) => <option key={y} value={y}>{y} ({ageGroup(y)})</option>)}
          </select>
        </label>
        <label className="col-span-1 sm:col-span-2">
          <span className="label">Team</span>
          <select name="gender" defaultValue={sp.gender ?? ""} className="input">
            <option value="">Boys or girls</option>
            {GENDERS.map((g) => <option key={g} value={g}>{GENDER[g]}</option>)}
          </select>
        </label>
        <label className="col-span-1 sm:col-span-2">
          <span className="label">Level</span>
          <select name="level" defaultValue={sp.level ?? ""} className="input">
            <option value="">Any level</option>
            {LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
          </select>
        </label>
        <label className="col-span-1 sm:col-span-2">
          <span className="label">Looking for</span>
          <select name="kind" defaultValue={sp.kind ?? ""} className="input">
            <option value="">Anything open</option>
            {Object.entries(OPENING_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="col-span-2 sm:col-span-2">
          <span className="label">Town</span>
          <input name="town" defaultValue={sp.town ?? ""} placeholder="Huntington" className="input" />
        </label>
        <div className="col-span-2 flex items-end gap-2 sm:col-span-2">
          <Submit className="btn flex-1">Search</Submit>
          {filtered && <Link href="/teams" className="btn-ghost">Clear</Link>}
        </div>
      </form>

      <Link href="/match" className="flex items-center gap-4 rounded-2xl bg-kit-wash p-4 transition-colors hover:bg-kit/10">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-kit text-white"><Sparkles size={20} /></span>
        <span className="text-[15px]"><strong>Not sure what fits?</strong> Describe your player and what matters to you. AI Match ranks these spots with reasons.</span>
      </Link>

      <section aria-label="Open spots on the app">
        <p className="mb-2 text-sm font-semibold text-ink-soft">{openings.length} open {openings.length === 1 ? "spot" : "spots"} on Wazza</p>
        {openings.length ? (
          <div className="panel overflow-hidden">{openings.map((o) => <FixtureRow key={o.id} o={o} />)}</div>
        ) : (
          <div className="panel px-6 py-12 text-center">
            <p className="display-sm">Nothing matches yet</p>
            <p className="mt-1 text-ink-soft">{filtered ? "Try a wider age range or clear the town." : "Coaches haven't posted openings yet. AI Match can search the web for tryouts near you."}</p>
            <div className="mt-4 flex justify-center gap-2">
              {filtered && <Link href="/teams" className="btn-ghost">Clear filters</Link>}
              <Link href="/match" className="btn">Try AI Match</Link>
            </div>
          </div>
        )}
      </section>

      {/* Tryouts, guest play and open spots posted elsewhere online. Starts on its own once you've searched. */}
      <WebFinds
        params={{ kind: sp.kind ?? "", birth_year: sp.birth_year ?? "", gender: sp.gender ?? "", level: sp.level ?? "", town: webTown }}
        signedIn={!!user}
        autoStart={filtered}
      />
    </div>
  );
}
