import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { fetchClips } from "@/lib/clips";
import { withLinks } from "@/lib/reels";
import { athleteName } from "@/lib/constants";
import ReelMaker from "@/components/ReelMaker";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Make a highlight reel · Wazza" };

export default async function ReelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  if (!user) redirect("/login");
  const [{ data: a }, { data: family }] = await Promise.all([
    supabase.from("athletes").select("id, first_name, last_initial, owner_id").eq("id", id).maybeSingle(),
    supabase.rpc("is_family_of_athlete", { a: id }),
  ]);
  if (!a) notFound();
  if (a.owner_id !== user.id && family !== true) redirect(`/athletes/${id}`);
  const [clips, { data: reelRows, error }] = await Promise.all([
    fetchClips(supabase, user.id, { athleteId: id, limit: 60 }),
    supabase.from("reels").select("*").eq("athlete_id", id).order("created_at", { ascending: false }).limit(20),
  ]);
  const reels = error ? [] : await withLinks(reelRows ?? []);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href={`/athletes/${id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft hover:text-ink"><ChevronLeft size={16} /> {athleteName(a)}</Link>
      <div>
        <h1 className="display-lg">Highlight reel</h1>
        <p className="mt-2 text-ink-soft">Wazza puts your best clips together behind a title card, ready to send to a coach.</p>
      </div>
      <ReelMaker
        athleteId={id}
        name={athleteName(a)}
        clips={clips.map((c) => ({ id: c.id, poster_url: c.poster_url, visibility: c.visibility, caption: c.caption }))}
        initialReels={reels}
        notice={error ? "Highlight reels need a database update (migration 0021)." : undefined}
      />
    </div>
  );
}
