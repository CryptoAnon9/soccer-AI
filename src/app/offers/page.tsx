import Link from "next/link";
import { redirect } from "next/navigation";
import { Inbox } from "lucide-react";
import { getSessionProfile, signClipMedia } from "@/lib/supabase/server";
import { athleteName } from "@/lib/constants";
import { sanitizeEdits } from "@/lib/edits";
import OfferCard from "@/components/OfferCard";

export const dynamic = "force-dynamic";

function ago(iso: string) {
  const h = (Date.now() - new Date(iso).getTime()) / 3600_000;
  if (h < 1) return "just now";
  if (h < 24) return `${Math.round(h)}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

/** Clips coaches sent to this family, waiting for a yes or no. */
export default async function OffersPage() {
  const { supabase, user } = await getSessionProfile();
  if (!user) redirect("/login?next=/offers");
  const { data } = await supabase
    .from("clip_offers")
    .select("id, created_at, caption, video_path, trim_start, trim_end, speed, look, label_text, label_pos, athlete:athletes(id, first_name, last_initial), team:teams(club_name, team_name), coach:profiles!clip_offers_coach_id_fkey(display_name)")
    .eq("status", "pending")
    .neq("coach_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (data ?? []) as any[];
  const { videos, posters } = rows.length ? await signClipMedia(rows.map((r) => r.video_path)) : { videos: {}, posters: {} };

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div>
        <h1 className="display-lg">Clips from coaches</h1>
        <p className="mt-2 text-ink-soft">Your player&apos;s coach filmed these. Nothing is posted until you add it.</p>
      </div>
      {rows.length === 0 ? (
        <div className="panel px-6 py-14 text-center">
          <Inbox size={28} className="mx-auto text-ink-soft" />
          <p className="display-sm mt-3">You&apos;re all caught up</p>
          <p className="mt-1 text-ink-soft">When a coach sends a clip of your player, it shows up here.</p>
          <Link href="/" className="btn mt-4">Watch clips</Link>
        </div>
      ) : rows.map((r) => (
        <OfferCard key={r.id} offer={{
          id: r.id,
          player: r.athlete ? athleteName(r.athlete) : "your player",
          athleteId: r.athlete?.id ?? "",
          coach: r.coach?.display_name ?? "",
          team: r.team ? `${r.team.club_name} ${r.team.team_name}` : "",
          caption: r.caption,
          video: videos[r.video_path] ?? null,
          poster: posters[r.video_path] ?? null,
          edits: sanitizeEdits({ trimStart: r.trim_start, trimEnd: r.trim_end, speed: r.speed, look: r.look, labelText: r.label_text, labelPos: r.label_pos }),
          when: ago(r.created_at),
        }} />
      ))}
    </div>
  );
}
