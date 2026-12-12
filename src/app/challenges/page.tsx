import Link from "next/link";
import { Trophy } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { endsLabel, todayNY } from "@/lib/challenges";

export const dynamic = "force-dynamic";

export default async function ChallengesPage() {
  const { supabase } = await getSessionProfile();
  const { data } = await supabase.from("challenges").select("id, title, description, starts_on, ends_on").order("starts_on", { ascending: false }).limit(30);
  const today = todayNY();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="display-lg">Weekly challenges</h1>
        <p className="mt-1 text-ink-soft">A new skill challenge every week. Post your clip and tag it to enter.</p>
      </div>
      {!data?.length ? <p className="text-ink-soft">No challenges yet. Check back soon.</p> : (
        <div className="panel overflow-hidden">
          {data.map((c) => {
            const live = c.starts_on <= today && today <= c.ends_on;
            return (
              <Link key={c.id} href={`/challenges/${c.id}`} className="row flex items-start gap-4 p-4 hover:bg-field/60">
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${live ? "bg-yellow text-ink" : "bg-field text-ink-soft"}`}><Trophy size={20} /></span>
                <span className="min-w-0">
                  <span className="block font-bold">{c.title}</span>
                  <span className="text-sm text-ink-soft">{live ? `Open until ${endsLabel(c.ends_on)}` : c.ends_on < today ? "Finished" : `Starts ${endsLabel(c.starts_on)}`}</span>
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
