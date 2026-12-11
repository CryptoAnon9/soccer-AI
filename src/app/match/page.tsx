import Link from "next/link";
import { getSessionProfile } from "@/lib/supabase/server";
import MatchForm from "@/components/MatchForm";
import { athleteName } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function MatchPage() {
  const { supabase, user, profile } = await getSessionProfile();
  if (!user || !profile) {
    return (
      <div className="card mt-6 space-y-3 text-center">
        <h1 className="text-xl font-bold">✨ AI team match</h1>
        <p className="text-sm text-neutral-600">Sign in and add your player to get ranked team matches with reasons.</p>
        <Link href="/login" className="btn">Sign in</Link>
      </div>
    );
  }
  const { data: athletes } = await supabase.from("athletes").select("id, first_name, last_initial").eq("owner_id", user.id);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">✨ AI team match</h1>
      <p className="text-sm text-neutral-600">
        Tell us what matters: how far you&apos;ll drive, budget, practice nights, whether you want max playing time or the
        toughest competition. We&apos;ll rank the open spots and explain why.
      </p>
      <MatchForm athletes={(athletes ?? []).map((a) => ({ id: a.id, name: athleteName(a) }))} />
    </div>
  );
}
