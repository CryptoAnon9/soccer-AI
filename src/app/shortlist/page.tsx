import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { toggleShortlist } from "@/app/actions";
import PlayerSticker from "@/components/PlayerSticker";

export const dynamic = "force-dynamic";

export default async function ShortlistPage() {
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (profile?.role !== "coach") redirect("/");
  const { data } = await supabase
    .from("shortlists")
    .select("athlete_id, note, created_at, athlete:athletes(id, first_name, last_initial, birth_year, gender, level, positions, town, looking_for_team)")
    .eq("coach_id", user.id)
    .order("created_at", { ascending: false });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (data ?? []).filter((r: any) => r.athlete) as any[];
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="display-lg">Your shortlist</h1>
        <p className="mt-1 text-ink-soft">Players you&apos;ve saved while scouting. Only you can see this list.</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-ink-soft">Nothing saved yet. Tap &ldquo;Save to shortlist&rdquo; on any player&apos;s page.</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          {rows.map((r) => (
            <div key={r.athlete_id} className="space-y-2">
              <Link href={`/athletes/${r.athlete.id}`} className="block transition-transform hover:-translate-y-0.5"><PlayerSticker a={r.athlete} size="sm" /></Link>
              <form action={toggleShortlist.bind(null, r.athlete.id, false, undefined)} className="text-right">
                <button className="text-sm font-semibold text-ink-soft hover:text-red">Remove</button>
              </form>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
