import Submit from "@/components/Submit";
import Link from "next/link";
import { BadgeCheck, GraduationCap, MessageCircle, Search } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import Avatar from "@/components/Avatar";
const GENDER_LABEL: Record<string, string> = { boys: "Men's", girls: "Women's", coed: "Coed" };

export const metadata = { title: "College programs" };
const DIVS = ["D1", "D2", "D3", "NAIA", "JUCO"] as const;

type Coach = { id: string; display_name: string; college_school: string; college_division: string };
type Team = { id: string; coach_id: string; club_name: string; team_name: string; gender: string; town: string };

/** Approved college coaches, grouped by school, for teens and parents to reach out for recruiting. */
export default async function CollegesPage({ searchParams }: { searchParams: Promise<{ div?: string; q?: string; g?: string }> }) {
  const sp = await searchParams;
  const { supabase, user, profile } = await getSessionProfile();

  let q = supabase.from("profiles").select("id, display_name, college_school, college_division").eq("college_verified", true).eq("banned", false);
  if (sp.div && (DIVS as readonly string[]).includes(sp.div)) q = q.eq("college_division", sp.div);
  if (sp.q?.trim()) q = q.ilike("college_school", `%${sp.q.trim().replace(/[%_]/g, "")}%`);
  const [{ data: coachRows, error }, { data: links }] = await Promise.all([
    q.order("college_school").limit(300),
    profile?.role === "player" ? supabase.rpc("my_guardian_links") : Promise.resolve({ data: null }),
  ]);
  const coaches = (coachRows ?? []) as Coach[];
  const { data: teamRows } = coaches.length
    ? await supabase.from("teams").select("id, coach_id, club_name, team_name, gender, town").in("coach_id", coaches.map((c) => c.id))
    : { data: [] };
  let teams = (teamRows ?? []) as Team[];
  if (sp.g === "boys" || sp.g === "girls") teams = teams.filter((t) => t.gender === sp.g || t.gender === "coed");

  // One card per school
  const schools = new Map<string, { division: string; coaches: Coach[]; teams: Team[] }>();
  for (const c of coaches) {
    const coachTeams = teams.filter((t) => t.coach_id === c.id);
    if ((sp.g === "boys" || sp.g === "girls") && !coachTeams.length) continue;
    const k = c.college_school.trim();
    const s = schools.get(k) ?? { division: c.college_division, coaches: [], teams: [] };
    s.coaches.push(c);
    s.teams.push(...coachTeams);
    schools.set(k, s);
  }

  const canMessage = !!user && (profile?.role === "parent" || profile?.role === "player");
  const needsParent = profile?.role === "player" && !((links ?? []) as { status: string }[]).some((l) => l.status === "accepted");
  const chip = (active: boolean) => `rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${active ? "bg-ink text-white" : "bg-field text-ink hover:bg-line"}`;
  const href = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/colleges${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="display-lg flex items-center gap-3"><GraduationCap size={34} /> College programs</h1>
        <p className="max-w-2xl text-ink-soft">College coaches verified on Wazza. Players can message them directly, and a linked parent is always included in the chat.</p>
      </header>

      {profile?.role === "player" && (
        <p className="notice">
          {needsParent ? <>Link a parent first; they&apos;re included in every chat with a college coach. <Link href="/me#parent" className="font-semibold underline">Link a parent</Link>. </> : null}
          NCAA rules: you can write to any college coach anytime, but D1 and D2 coaches can only reply from June 15 after your sophomore year.
        </p>
      )}

      <div className="space-y-3">
        <form action="/colleges" className="flex gap-2">
          {sp.div && <input type="hidden" name="div" value={sp.div} />}
          {sp.g && <input type="hidden" name="g" value={sp.g} />}
          <label className="flex flex-1 items-center gap-2 rounded-full border border-line bg-paper px-4 focus-within:border-ink">
            <Search size={16} className="text-ink-soft" />
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Search schools" style={{ outline: "none" }} className="h-11 flex-1 bg-transparent" />
          </label>
          <Submit className="btn">Search</Submit>
        </form>
        <div className="flex flex-wrap gap-2">
          <Link href={href({ div: undefined })} className={chip(!sp.div)}>All divisions</Link>
          {DIVS.map((d) => <Link key={d} href={href({ div: d })} className={chip(sp.div === d)}>{d}</Link>)}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={href({ g: undefined })} className={chip(!sp.g)}>Men&apos;s and women&apos;s</Link>
          <Link href={href({ g: "girls" })} className={chip(sp.g === "girls")}>Women&apos;s</Link>
          <Link href={href({ g: "boys" })} className={chip(sp.g === "boys")}>Men&apos;s</Link>
        </div>
      </div>

      {error ? (
        <p className="notice">College programs switch on once the latest database update (0012) is run.</p>
      ) : schools.size === 0 ? (
        <div className="panel space-y-2 p-8 text-center">
          <GraduationCap size={34} className="mx-auto text-ink-soft" />
          <p className="font-bold">{sp.q || sp.div || sp.g ? "No programs match those filters" : "No college coaches have joined yet"}</p>
          <p className="text-sm text-ink-soft">
            {sp.q || sp.div || sp.g ? "Try another division or search." : "Coach at a college? Apply from your profile page to get verified and start recruiting here."}
          </p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {[...schools.entries()].map(([school, s]) => (
            <li key={school} className="panel space-y-3 p-5">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-xl font-bold leading-tight">{school}</h2>
                <span className="chip-kit shrink-0">{s.division}</span>
              </div>
              {s.teams.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {s.teams.map((t) => (
                    <Link key={t.id} href={`/teams/${t.id}`} className="chip press">{t.team_name} · {GENDER_LABEL[t.gender] ?? t.gender}</Link>
                  ))}
                </div>
              )}
              <ul className="divide-y divide-line">
                {s.coaches.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-2.5">
                    <Avatar name={c.display_name} dark size={40} />
                    <p className="min-w-0 flex-1 truncate font-semibold">{c.display_name} <BadgeCheck size={14} className="inline align-[-2px]" aria-label="Verified" /></p>
                    {canMessage && c.id !== user?.id && (
                      needsParent
                        ? <Link href="/me#parent" className="btn-ghost px-4 py-2 text-sm">Link a parent</Link>
                        : <Link href={`/messages/new?to=${c.id}${s.teams.find((t) => t.coach_id === c.id) ? `&team=${s.teams.find((t) => t.coach_id === c.id)!.id}` : ""}`} className="btn px-4 py-2 text-sm"><MessageCircle size={15} /> Message</Link>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {!user && <p className="text-center text-sm text-ink-soft"><Link href="/login?mode=signup" className="font-semibold underline">Create a free account</Link> to message college coaches.</p>}
    </div>
  );
}
