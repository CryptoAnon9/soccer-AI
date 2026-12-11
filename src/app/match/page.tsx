import Link from "next/link";
import { Sparkles } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import MatchForm from "@/components/MatchForm";
import { athleteName } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function MatchPage() {
  const { supabase, user, profile } = await getSessionProfile();
  const header = (
    <div>
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-kit text-white"><Sparkles size={24} /></span>
      <h1 className="display-lg mt-4">AI Match</h1>
      <p className="mt-2 max-w-md text-ink-soft">
        Tell us what matters: drive time, budget, practice nights, playing time or the toughest competition. We search clubs and tryouts near you, plus spots posted on Pitchside, and explain the best fits.
      </p>
    </div>
  );
  if (!user || !profile) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        {header}
        <Link href="/login?mode=signup" className="btn">Create a free account to use AI Match</Link>
      </div>
    );
  }
  const { data: athletes } = await supabase.from("athletes").select("id, first_name, last_initial, town").eq("owner_id", user.id);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {header}
      <MatchForm athletes={(athletes ?? []).map((a) => ({ id: a.id, name: athleteName(a), town: a.town }))} defaultTown={profile.town ?? ""} />
    </div>
  );
}
