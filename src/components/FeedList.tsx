"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import ClipCard from "@/components/ClipCard";
import { FeedRoot } from "@/components/feedRoot";
import type { Clip } from "@/lib/clips";
import { FEED_PAGE } from "@/lib/constants";

/**
 * The highlights feed: one clip per screen, and each swipe (or arrow key) moves exactly one clip,
 * even on a hard flick. Swiping sideways (or ← →) switches Latest and Following, like TikTok.
 * The first page comes from the server; the rest loads as you go.
 */
export default function FeedList({ initial, me, following }: { initial: Clip[]; me: string | null; following: boolean }) {
  const [clips, setClips] = useState(initial);
  const [done, setDone] = useState(initial.length < FEED_PAGE);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  useEffect(() => { pathRef.current = pathname; }, [pathname]);
  const canSwitch = !!me; // Following needs an account

  // Latest is the left tab and Following the right, so swiping left opens Following.
  const followingRef = useRef(following);
  useEffect(() => { followingRef.current = following; }, [following]);
  const switchTab = useRef((toFollowing: boolean) => {
    const box = scroller.current;
    if (!box || toFollowing === followingRef.current) return;
    box.style.transition = "transform 200ms ease-in, opacity 200ms ease-in";
    box.style.transform = `translateX(${toFollowing ? "-40%" : "40%"})`;
    box.style.opacity = "0";
    router.push(toFollowing ? `${pathRef.current}?feed=following` : pathRef.current);
    // If the other tab never arrives (offline, error), bring this one back.
    window.setTimeout(() => {
      if (followingRef.current === toFollowing) return;
      box.style.transition = "transform 200ms ease-out, opacity 200ms ease-out";
      box.style.transform = "";
      box.style.opacity = "";
    }, 4000);
  }).current;

  // Switching Latest / Following gives a new first page.
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setClips(initial);
    setDone(initial.length < FEED_PAGE);
  }
  const shownTab = useRef(following);
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    box.scrollTo({ top: 0 });
    if (shownTab.current === following) return;
    shownTab.current = following;
    // Slide the new tab in from the side it lives on.
    box.style.transition = "none";
    box.style.transform = `translateX(${following ? "30%" : "-30%"})`;
    box.style.opacity = "0";
    void box.offsetWidth;
    box.style.transition = "transform 260ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 200ms ease-out";
    box.style.transform = "";
    box.style.opacity = "";
  }, [initial, following]);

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
    let startX = 0;
    let axis: "x" | "y" | null = null;
    let dx = 0;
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
      startX = e.touches[0].clientX;
      axis = null;
      dx = 0;
      startT = performance.now();
      startPage = Math.round(box.scrollTop / box.clientHeight);
    };
    // Sideways drag: the feed follows the finger toward the other tab.
    const onMove = (e: TouchEvent) => {
      const t = e.touches[0];
      const mx = t.clientX - startX;
      const my = t.clientY - startY;
      if (!axis && Math.hypot(mx, my) > 12) {
        const towardOther = followingRef.current ? mx > 0 : mx < 0;
        axis = canSwitch && towardOther && Math.abs(mx) > Math.abs(my) * 1.3 ? "x" : "y";
      }
      if (axis !== "x") return;
      dx = mx;
      box.style.transition = "none";
      box.style.transform = `translateX(${dx * 0.5}px)`;
      box.style.opacity = String(Math.max(0.35, 1 - Math.abs(dx) / box.clientWidth));
    };
    const onEnd = (e: TouchEvent) => {
      if (axis === "x") {
        const fast = Math.abs(dx) / Math.max(1, performance.now() - startT) > 0.5;
        if (Math.abs(dx) > Math.min(90, box.clientWidth * 0.22) || (fast && Math.abs(dx) > 30)) {
          switchTab(!followingRef.current);
        } else {
          box.style.transition = "transform 200ms ease-out, opacity 200ms ease-out";
          box.style.transform = "";
          box.style.opacity = "";
        }
        axis = null;
        return;
      }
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
    box.addEventListener("touchmove", onMove, { passive: true });
    box.addEventListener("touchend", onEnd, { passive: true });
    box.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      box.removeEventListener("touchstart", onStart);
      box.removeEventListener("touchmove", onMove);
      box.removeEventListener("touchend", onEnd);
      box.removeEventListener("touchcancel", onEnd);
      window.clearTimeout(settle);
    };
  }, [canSwitch, switchTab]);

  // Arrow keys, Page Up/Down and j/k move one clip on a computer; ← → switch tabs.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const box = scroller.current;
      const t = e.target as HTMLElement | null;
      if (!box || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (document.body.style.overflow === "hidden") return; // comments are open
      if (canSwitch && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        e.preventDefault();
        switchTab(e.key === "ArrowRight");
        return;
      }
      const dir = ["ArrowDown", "PageDown", "j"].includes(e.key) ? 1 : ["ArrowUp", "PageUp", "k"].includes(e.key) ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      box.scrollTo({ top: (Math.round(box.scrollTop / box.clientHeight) + dir) * box.clientHeight, behavior: "smooth" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canSwitch, switchTab]);

  return (
    <FeedRoot.Provider value={scroller}>
      <div
        ref={scroller}
        className="h-full touch-pan-y snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {clips.length === 0 && (
          // Lives inside the swipeable feed so you can still swipe between tabs from here.
          <div className="grid h-full snap-start place-items-center px-6 text-center text-white">
            <div className="max-w-[460px]">
              <p className="display-sm">{following ? "Nothing from players you follow yet" : "No highlights yet"}</p>
              <p className="mt-2 text-white/65">
                {following ? "Follow players from their profile and their new clips show up here." : "Post the first clip and it shows up here for everyone."}
              </p>
              {following ? (
                <Link href="/search" className="btn mt-5 bg-white text-ink hover:bg-white/85">Find players</Link>
              ) : (
                <Link href={me ? "/upload" : "/login?mode=signup"} className="btn mt-5 bg-white text-ink hover:bg-white/85">Post a clip</Link>
              )}
              {following && <p className="mt-6 text-sm text-white/55">Swipe right for Latest</p>}
            </div>
          </div>
        )}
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
