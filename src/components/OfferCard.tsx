"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Globe, Lock, X } from "lucide-react";
import ClipPlayer from "@/components/ClipPlayer";
import { respondToClipOffer } from "@/app/actions";
import type { ClipEdits } from "@/lib/edits";

/** One clip a coach sent: watch it, then add it to the player's card (public or private) or decline. */
export default function OfferCard({ offer }: {
  offer: { id: string; player: string; athleteId: string; coach: string; team: string; caption: string | null; video: string | null; poster: string | null; edits: ClipEdits; when: string };
}) {
  const router = useRouter();
  // "Coach Dana", but not "Coach Coach Dana" when the name already says it.
  const coach = /^coach\b/i.test(offer.coach) ? offer.coach : `Coach ${offer.coach}`;
  const [vis, setVis] = useState<"public" | "private">("public");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<null | "approved" | "declined">(null);
  const [pending, start] = useTransition();

  const answer = (accept: boolean) => start(async () => {
    setError(null);
    const r = await respondToClipOffer(offer.id, accept, vis);
    if (r.error) return setError(r.error);
    setDone(accept ? "approved" : "declined");
    if (accept && r.postId) router.push(`/clips/${r.postId}`);
    else router.refresh();
  });

  if (done === "declined") return <p className="panel p-5 text-sm text-ink-soft">Declined. {coach} won&apos;t be notified, and the clip isn&apos;t posted anywhere.</p>;

  return (
    <article className="panel overflow-hidden">
      <div className="p-4 sm:p-5">
        <p className="font-bold">{coach} sent a clip of {offer.player}</p>
        <p className="text-sm text-ink-soft">{offer.team} · {offer.when}</p>
        {offer.caption && <p className="mt-2 text-[15px]">&ldquo;{offer.caption}&rdquo;</p>}
      </div>
      <div className="bg-ink">
        {offer.video
          ? <ClipPlayer src={offer.video} poster={offer.poster} edits={offer.edits} className="mx-auto aspect-[9/16] max-h-[60vh] w-full" />
          : <p className="grid aspect-video place-items-center text-sm text-white/60">This video couldn&apos;t load. Refresh to try again.</p>}
      </div>
      <div className="space-y-3 p-4 sm:p-5">
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="label">If you add it</legend>
          {([
            { v: "public", icon: Globe, title: "Public", text: "Anyone on Wazza" },
            { v: "private", icon: Lock, title: "Private", text: "You and coaches you've contacted" },
          ] as const).map(({ v, icon: Icon, title, text }) => (
            <label key={v} className="flex cursor-pointer flex-col gap-1 rounded-2xl border-2 border-line bg-paper p-3 has-[:checked]:border-kit has-[:checked]:bg-kit-wash">
              <input type="radio" name={`vis-${offer.id}`} className="sr-only" checked={vis === v} onChange={() => setVis(v)} />
              <span className="flex items-center gap-2 font-bold"><Icon size={16} /> {title}</span>
              <span className="text-xs text-ink-soft">{text}</span>
            </label>
          ))}
        </fieldset>
        <div className="flex gap-2">
          <button type="button" onClick={() => answer(true)} disabled={pending} className="btn flex-1 py-3 disabled:opacity-60"><Check size={18} /> {pending ? "Adding…" : `Add to ${offer.player}'s card`}</button>
          <button type="button" onClick={() => answer(false)} disabled={pending} className="btn-ghost py-3 disabled:opacity-60"><X size={18} /> Decline</button>
        </div>
        {error && <p role="alert" className="notice-red">{error}</p>}
      </div>
    </article>
  );
}
