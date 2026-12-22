"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Suggestion } from "@/lib/suggestions";
import SuggestedPlayers from "@/components/SuggestedPlayers";

/** The Following tab before you follow anyone: players to follow right there, not a dead end. */
export default function FollowingEmpty({ onRefresh, onSwitch }: { onRefresh: () => void; onSwitch?: () => void }) {
  const [players, setPlayers] = useState<Suggestion[] | null>(null);
  const [followed, setFollowed] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/suggestions").then((r) => (r.ok ? r.json() : { players: [] })).then((j) => live && setPlayers(j.players ?? []), () => live && setPlayers([]));
    return () => { live = false; };
  }, []);

  return (
    <div className="grid h-full snap-start place-items-center px-4 py-14 text-white">
      <div className="w-full max-w-[520px] text-center" onClickCapture={(e) => { if ((e.target as HTMLElement).closest("button[aria-pressed]")) setFollowed(true); }}>
        <p className="display-sm">Follow players to fill this feed</p>
        <p className="mt-2 text-white/65">Their new clips show up here. Teammates show up on their own once you join your team.</p>
        {players === null ? (
          <span className="mx-auto mt-8 block h-7 w-7 animate-spin rounded-full border-2 border-white/25 border-t-white" aria-label="Loading players" />
        ) : players.length > 0 ? (
          <div className="mt-6 text-left"><SuggestedPlayers players={players.slice(0, 6)} dark grid /></div>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {followed ? (
            <button type="button" onClick={onRefresh} className="btn bg-white text-ink hover:bg-white/85">See their clips</button>
          ) : (
            <Link href="/join" className="btn bg-white text-ink hover:bg-white/85">Join your team</Link>
          )}
          <Link href="/search" className="btn border border-white/30 bg-transparent text-white hover:bg-white/10">Search players</Link>
        </div>
        {onSwitch && (
          <button type="button" onClick={onSwitch} className="mt-6 block w-full text-sm text-white/55 hover:text-white">Swipe right for Latest</button>
        )}
      </div>
    </div>
  );
}
