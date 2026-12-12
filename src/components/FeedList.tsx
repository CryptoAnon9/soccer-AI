"use client";

import { useEffect, useRef, useState } from "react";
import ClipCard from "@/components/ClipCard";
import type { Clip } from "@/lib/clips";
import { FEED_PAGE } from "@/lib/constants";

/** The highlights feed: first page comes from the server, the rest loads as you scroll. */
export default function FeedList({ initial, me, following }: { initial: Clip[]; me: string | null; following: boolean }) {
  const [clips, setClips] = useState(initial);
  const [done, setDone] = useState(initial.length < FEED_PAGE);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);

  // Switching Latest / Following gives a new first page.
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setClips(initial);
    setDone(initial.length < FEED_PAGE);
  }

  useEffect(() => {
    const el = sentinel.current;
    if (!el || done) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || loading.current) return;
        const last = clips[clips.length - 1];
        if (!last) return;
        loading.current = true;
        setFailed(false);
        const q = new URLSearchParams({ before: last.created_at, ...(following ? { feed: "following" } : {}) });
        fetch(`/api/feed?${q}`, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : Promise.reject()))
          .then(({ clips: more }: { clips: Clip[] }) => {
            setClips((cs) => [...cs, ...more.filter((m) => !cs.some((c) => c.id === m.id))]);
            if (more.length < FEED_PAGE) setDone(true);
          })
          .catch(() => setFailed(true))
          .finally(() => { loading.current = false; });
      },
      { rootMargin: "200% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [clips, done, following]);

  return (
    <>
      {clips.map((c) => <ClipCard key={c.id} clip={c} me={me} variant="feed" />)}
      {!done && (
        <div ref={sentinel} className="flex justify-center py-6" aria-live="polite">
          {failed ? (
            <button type="button" className="text-sm font-semibold text-white underline" onClick={() => { setFailed(false); setClips((c) => [...c]); }}>
              Couldn&apos;t load more. Try again
            </button>
          ) : (
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/25 border-t-white" aria-label="Loading more highlights" />
          )}
        </div>
      )}
      {done && clips.length > FEED_PAGE && <p className="pb-4 text-center text-sm text-white/55">You&apos;re all caught up.</p>}
    </>
  );
}
