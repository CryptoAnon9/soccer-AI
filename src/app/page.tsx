import Link from "next/link";
import { getSessionProfile } from "@/lib/supabase/server";
import { fetchClips } from "@/lib/clips";
import ClipCard from "@/components/ClipCard";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const { supabase, user, profile } = await getSessionProfile();
  if (user && !profile) redirect("/onboarding");
  const clips = await fetchClips(supabase, user?.id ?? null);

  return (
    <div className="space-y-4">
      {!user && (
        <section className="card bg-pitch text-white">
          <h1 className="text-2xl font-black">Show what you can do. Find where you fit.</h1>
          <p className="mt-1 text-sm text-white/85">
            Players post highlights. Coaches post openings. AI helps families find the right team.
          </p>
          <div className="mt-3 flex gap-2">
            <Link href="/login?mode=signup" className="btn bg-white text-pitch hover:bg-white/90">Join free</Link>
            <Link href="/teams" className="btn-ghost border-white/40 text-white hover:bg-white/10">Browse teams</Link>
          </div>
        </section>
      )}
      {clips.length === 0 ? (
        <p className="py-16 text-center text-neutral-500">No clips yet. Be the first to post one!</p>
      ) : (
        clips.map((c) => <ClipCard key={c.id} clip={c} me={user?.id ?? null} />)
      )}
    </div>
  );
}
