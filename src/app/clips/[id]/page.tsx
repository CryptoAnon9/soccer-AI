import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { fetchClips } from "@/lib/clips";
import ClipCard from "@/components/ClipCard";
import { ageGroup, athleteName } from "@/lib/constants";

export const dynamic = "force-dynamic";

async function load(id: string) {
  const { supabase, user } = await getSessionProfile();
  const [clip] = await fetchClips(supabase, user?.id ?? null, { postId: id, limit: 1 });
  return { clip, user };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { clip } = await load(id);
  if (!clip) return { title: "Clip not available · Pitchside" };
  const title = `${athleteName(clip.athlete)} · ${ageGroup(clip.athlete.birth_year)} highlight on Pitchside`;
  const description = clip.caption || "Youth soccer highlights and team finder.";
  return { title, description, openGraph: { title, description, type: "video.other" }, twitter: { card: "summary_large_image", title, description } };
}

export default async function ClipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { clip, user } = await load(id);
  if (!clip) notFound();
  return (
    <div className="space-y-8">
      <ClipCard clip={clip} me={user?.id ?? null} />
      <div className="mx-auto flex max-w-[460px] flex-wrap gap-3">
        <Link href={`/athletes/${clip.athlete.id}`} className="btn-ghost">More from {athleteName(clip.athlete)}</Link>
        {!user && <Link href="/login?mode=signup" className="btn">Join Pitchside free</Link>}
      </div>
    </div>
  );
}
