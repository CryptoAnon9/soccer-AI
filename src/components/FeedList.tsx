"use client";

import { useEffect, useRef, useState } from "react";
import ClipCard from "@/components/ClipCard";
import { FeedRoot } from "@/components/feedRoot";
import type { Clip } from "@/lib/clips";
import { FEED_PAGE } from "@/lib/constants";

/**
 * The highlights feed: one clip per screen, and each swipe (or arrow key) moves exactly one clip,
 * even on a hard flick. The first page comes from the server; the rest loads as you go.
 */
export default function FeedList({ initial, me, following }: { initial: Clip[]; me: string | null; following: boolean }) {
  const [clips, setClips] = useState(initial);
  const [done, setDone] = useState(initial.length < FEED_PAGE);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  // Switching Latest / Following gives a new first page.
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setClips(initial);
    setDone(initial.length < FEED_PAGE);
  }
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }); }, [initial]);

  // Load the next page a couple of clips before the end.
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
      { root: scroller.current, rootMargin: "200% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [clips, done, following]);

  // Mouse wheel and trackpad: one gesture moves exactly one clip. The trackpad's leftover
  // momentum is swallowed until it settles, so a big swipe doesn't skip several clips.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    let lockUntil = 0;
    let acc = 0;
    let reset: number | undefined;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // pinch-zoom or sideways
      e.preventDefault();
      const now = performance.now();
      if (now < lockUntil) { lockUntil = now + 220; return; }
      acc += e.deltaY;
      window.clearTimeout(reset);
      reset = window.setTimeout(() => { acc = 0; }, 200);
      if (Math.abs(acc) < 20) return;
      const page = Math.round(box.scrollTop / box.clientHeight) + Math.sign(acc);
      acc = 0;
      box.scrollTo({ top: page * box.clientHeight, behavior: "smooth" });
      lockUntil = now + 600;
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => { box.removeEventListener("wheel", onWheel); window.clearTimeout(reset); };
  }, []);

  // Touch: the finger drags the feed natively, but on release we pick the destination ourselves:
  // the next (or previous) clip if the swipe was far or fast enough, otherwise back to this one.
  // The browser's own momentum is switched off for that glide, so a hard flick never skips clips.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    let startY = 0;
    let startT = 0;
    let startPage = 0;
    let settle: number | undefined;
    const release = () => {
      box.style.overflowY = "";
      box.style.scrollSnapType = "";
      settle = undefined;
    };
    const onStart = (e: TouchEvent) => {
      if (settle) { window.clearTimeout(settle); release(); }
      startY = e.touches[0].clientY;
      startT = performance.now();
      startPage = Math.round(box.scrollTop / box.clientHeight);
    };
    const onEnd = (e: TouchEvent) => {
      const dy = startY - (e.changedTouches[0]?.clientY ?? startY); // positive = swiped up = next clip
      if (Math.abs(dy) < 6) return; // a tap, not a swipe
      const h = box.clientHeight;
      const fast = Math.abs(dy) / Math.max(1, performance.now() - startT) > 0.35; // px per ms
      const far = Math.abs(dy) > h * 0.18;
      const lastPage = Math.ceil((box.scrollHeight - h) / h);
      const target = Math.min(lastPage, Math.max(0, startPage + (fast || far ? Math.sign(dy) : 0)));
      box.style.overflowY = "hidden"; // stops the browser's own glide
      box.style.scrollSnapType = "none";
      box.scrollTo({ top: target * h, behavior: "smooth" });
      // Hand control back when the glide ends (or after a moment, for browsers without scrollend).
      box.addEventListener("scrollend", () => { window.clearTimeout(settle); release(); }, { once: true });
      settle = window.setTimeout(release, 700);
    };
    box.addEventListener("touchstart", onStart, { passive: true });
    box.addEventListener("touchend", onEnd, { passive: true });
    box.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      box.removeEventListener("touchstart", onStart);
      box.removeEventListener("touchend", onEnd);
      box.removeEventListener("touchcancel", onEnd);
      window.clearTimeout(settle);
    };
  }, []);

  // Arrow keys, Page Up/Down and j/k move one clip on a computer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const box = scroller.current;
      const t = e.target as HTMLElement | null;
      if (!box || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (document.body.style.overflow === "hidden") return; // comments are open
      const dir = ["ArrowDown", "PageDown", "j"].includes(e.key) ? 1 : ["ArrowUp", "PageUp", "k"].includes(e.key) ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      box.scrollTo({ top: (Math.round(box.scrollTop / box.clientHeight) + dir) * box.clientHeight, behavior: "smooth" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <FeedRoot.Provider value={scroller}>
      <div
        ref={scroller}
        className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {clips.map((c) => <ClipCard key={c.id} clip={c} me={me} variant="feed" />)}
        {!done && (
          <div ref={sentinel} className="flex h-24 snap-end items-center justify-center" aria-live="polite">
            {failed ? (
              <button type="button" className="text-sm font-semibold text-white underline" onClick={() => { setFailed(false); setClips((c) => [...c]); }}>
                Couldn&apos;t load more. Try again
              </button>
            ) : (
              <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/25 border-t-white" aria-label="Loading more highlights" />
            )}
          </div>
        )}
        {done && clips.length > 1 && <p className="flex h-24 snap-end items-center justify-center text-sm text-white/55">You&apos;re all caught up.</p>}
      </div>
    </FeedRoot.Provider>
  );
}
