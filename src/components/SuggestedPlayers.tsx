"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Check, Play, Plus } from "lucide-react";
import { followFromClip } from "@/app/actions";
import { setFollowing, useFollowing } from "@/lib/followState";
import { ageGroup, athleteName } from "@/lib/constants";
import type { Suggestion } from "@/lib/suggestions";

function FollowButton({ id, name, dark }: { id: string; name: string; dark?: boolean }) {
  const following = useFollowing(id, false);
  const [pending, start] = useTransition();
  function toggle() {
    const next = !following;
    setFollowing(id, next);
    start(async () => {
      const res = await followFromClip(id, next);
      if (res.error) setFollowing(id, !next);
    });
  }
  return (
    <button type="button" onClick={toggle} disabled={pending} aria-pressed={following} aria-label={following ? `Unfollow ${name}` : `Follow ${name}`}
      className={`flex h-9 w-full items-center justify-center gap-1 rounded-full text-sm font-bold transition-colors active:scale-95 ${
        following ? (dark ? "bg-white/15 text-white" : "border border-line bg-paper text-ink-soft") : dark ? "bg-white text-ink" : "bg-ink text-white"
      }`}>
      {following ? <><Check size={15} strokeWidth={3} /> Following</> : <><Plus size={15} strokeWidth={3} /> Follow</>}
    </button>
  );
}

/** A row of players to follow: preview image, name, age group, Follow. */
export default function SuggestedPlayers({ players, dark = false, grid = false }: { players: Suggestion[]; dark?: boolean; grid?: boolean }) {
  if (players.length === 0) return null;
  return (
    <ul className={grid
      ? "grid grid-cols-3 gap-2.5"
      : "-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:px-0"}>
      {players.map((p) => (
        <li key={p.id} className={grid ? "min-w-0" : "w-36 shrink-0 snap-start"}>
          <Link href={`/athletes/${p.id}`} className={`relative block aspect-[3/4] overflow-hidden rounded-2xl ${dark ? "bg-white/10" : "bg-ink"} active:opacity-80`}>
            {p.poster_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.poster_url} alt="" loading="lazy" className="h-full w-full object-cover" />
            ) : (
              <span className="grid h-full place-items-center text-white/40"><Play size={26} /></span>
            )}
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 to-transparent" />
            <span className="absolute left-2.5 top-2.5 rounded-lg bg-white px-1.5 py-0.5 font-display text-sm font-extrabold text-ink">{ageGroup(p.birth_year)}</span>
            <span className="absolute inset-x-2.5 bottom-2 text-left text-white">
              <span className="block truncate font-bold leading-tight">{athleteName(p)}</span>
              <span className="block truncate text-xs text-white/75">{[p.positions.slice(0, 2).join("/"), `${p.clips} ${p.clips === 1 ? "clip" : "clips"}`].filter(Boolean).join(" · ")}</span>
            </span>
          </Link>
          <div className="mt-2"><FollowButton id={p.id} name={athleteName(p)} dark={dark} /></div>
        </li>
      ))}
    </ul>
  );
}
