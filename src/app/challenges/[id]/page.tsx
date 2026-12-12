import Link from "next/link";
import { notFound } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { fetchClips } from "@/lib/clips";
import ClipCard from "@/components/ClipCard";
import { endsLabel, todayNY } from "@/lib/challenges";

export const dynamic = "force-dynamic";

export default async function ChallengePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSessionProfile();
  const { data: c } = await supabase.from("challenges").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  const { data: ids } = await supabase.from("posts").select("id").eq("challenge_id", id).limit(40);
  const clips = (await Promise.all((ids ?? []).map((r) => fetchClips(supabase, user?.id ?? null, { postId: r.id, limit: 1 })))).flat();
  const today = todayNY();
  const live = c.starts_on <= today && today <= c.ends_on;
  return (
    <div className="space-y-10">
      <section className="mx-auto max-w-2xl rounded-3xl bg-ink p-6 text-white sm:p-8">
        <p className="font-semibold">{live ? `Open until ${endsLabel(c.ends_on)}` : "This challenge is closed"}</p>
        <h1 className="display-lg mt-1">{c.title}</h1>
        {c.description && <p className="mt-3 max-w-md text-[15px]">{c.description}</p>}
        {live && user && profile?.role !== "coach" && <Link href={`/upload?challenge=${c.id}`} className="btn mt-5 bg-white text-ink hover:bg-white/85">Post your entry</Link>}
        {live && !user && <Link href="/login?mode=signup" className="btn mt-5 bg-white text-ink hover:bg-white/85">Join to enter</Link>}
      </section>
      <section className="space-y-12">
        <h2 className="display-md mx-auto max-w-[460px]">{clips.length} {clips.length === 1 ? "entry" : "entries"}</h2>
        {clips.map((clip) => <ClipCard key={clip.id} clip={clip} me={user?.id ?? null} />)}
      </section>
    </div>
  );
}
