import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { getSessionProfile, serviceClient } from "@/lib/supabase/server";
import { withLinks } from "@/lib/reels";
import { ageGroup, athleteName } from "@/lib/constants";
import ShareButton from "@/components/ShareButton";

export const dynamic = "force-dynamic";

async function load(id: string) {
  // Public, finished reels are watchable by anyone with the link; others only by the family.
  const { supabase, user } = await getSessionProfile();
  const { data: open } = await serviceClient().from("reels").select("*").eq("id", id).eq("visibility", "public").eq("status", "ready").maybeSingle();
  const { data: mine } = !open && user ? await supabase.from("reels").select("*").eq("id", id).maybeSingle() : { data: null };
  const row = open ?? mine;
  if (!row || row.status !== "ready") return null;
  const { data: a } = await serviceClient().from("athletes").select("id, first_name, last_initial, birth_year, positions").eq("id", row.athlete_id).maybeSingle();
  const [reel] = await withLinks([row]);
  return { reel, a, signedIn: !!user, family: !!mine || (!!user && row.owner_id === user.id) };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const r = await load((await params).id);
  // No video frame in link previews (kids' faces); just the name.
  return { title: r?.a ? `${athleteName(r.a)} highlights · Wazza` : "Highlight reel · Wazza", robots: { index: false } };
}

export default async function ReelWatch({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await load(id);
  if (!r || !r.a) notFound();
  const { reel, a } = r;
  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="overflow-hidden rounded-3xl bg-black">
        {reel.video_url && <video src={reel.video_url} poster={reel.poster_url ?? undefined} controls playsInline preload="metadata" className="mx-auto max-h-[75dvh] w-full" />}
      </div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/athletes/${a.id}`} className="display-md hover:underline">{athleteName(a)}</Link>
          <p className="text-ink-soft">{[ageGroup(a.birth_year), (a.positions ?? []).join(" / ")].filter(Boolean).join(" · ")}{reel.seconds ? ` · ${Math.round(reel.seconds)}s` : ""}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {reel.visibility === "public" && <ShareButton path={`/reels/${reel.id}`} title={`${athleteName(a)} highlights`} />}
          {r.family && reel.video_url && <a href={reel.video_url} download={`${athleteName(a).replace(/[^A-Za-z0-9]+/g, "-")}-highlights.mp4`} className="btn-ghost"><Download size={16} /> Download</a>}
        </div>
      </div>
      {r.family && reel.visibility === "private" && <p className="text-sm text-ink-soft">Only your family can watch this reel because it includes a private clip. Download it to send it yourself.</p>}
      {!r.signedIn && <p className="text-center text-sm text-ink-soft">Made on <Link href="/" className="font-semibold text-ink underline">Wazza</Link>, youth soccer highlights and team finder.</p>}
    </div>
  );
}
