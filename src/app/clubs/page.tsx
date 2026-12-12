import Link from "next/link";
import { Plus } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ClubsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q: raw = "" } = await searchParams;
  const q = raw.replace(/[,()%*\\]/g, " ").trim().slice(0, 60);
  const { supabase, profile } = await getSessionProfile();
  let query = supabase.from("clubs").select("id, name, town, logo_url").order("name").limit(60);
  if (q) query = query.or(`name.ilike.%${q}%,town.ilike.%${q}%`);
  const { data: clubs } = await query;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display-lg">Clubs</h1>
          <p className="mt-1 text-ink-soft">Club pages with every team, coach and announcement in one place.</p>
        </div>
        {profile?.role === "coach" && <Link href="/clubs/new" className="btn"><Plus size={18} /> Create a club page</Link>}
      </div>
      <form><input name="q" defaultValue={raw} placeholder="Search clubs or towns" aria-label="Search clubs" className="input rounded-full" /></form>
      {!clubs?.length ? (
        <p className="text-ink-soft">{q ? "No clubs match that search." : "No club pages yet."}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {clubs.map((c) => (
            <Link key={c.id} href={`/clubs/${c.id}`} className="panel flex items-center gap-4 p-4 hover:border-kit">
              {c.logo_url ? <img src={c.logo_url} alt="" className="h-14 w-14 rounded-xl object-cover" /> : <span className="grid h-14 w-14 place-items-center rounded-xl bg-ink font-display text-2xl font-extrabold text-white">{c.name.slice(0, 2).toUpperCase()}</span>}
              <span><span className="block font-bold">{c.name}</span><span className="text-sm text-ink-soft">{c.town}</span></span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
