"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import FollowingEmpty from "@/components/FollowingEmpty";
import { rememberMedia } from "@/components/MediaCacheSetup";
import { usePathname, useRouter } from "next/navigation";
import ClipCard from "@/components/ClipCard";
import { FeedRoot } from "@/components/feedRoot";
import type { Clip } from "@/lib/clips";
import { FEED_PAGE } from "@/lib/constants";

type Tab = "latest" | "following";
const TABS: Tab[] = ["latest", "following"]; // left to right
const LABEL: Record<Tab, string> = { latest: "Latest", following: "Following" };

function fetchFeed(tab: Tab, before?: string): Promise<Clip[]> {
  const q = new URLSearchParams({ ...(before ? { before } : {}), ...(tab === "following" ? { feed: "following" } : {}) });
  return fetch(`/api/feed?${q}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("feed"))))
    .then((d: { clips: Clip[] }) => d.clips);
}

/** Which clip is showing, from the scroll position (each clip is exactly one screen tall). */
const pageOf = (box: HTMLElement) => Math.round(box.scrollTop / box.clientHeight);

/**
 * Our own glide to a clip: quick start, soft landing, about a quarter second. The browser's
 * smooth scroll is slow to start on iPhones, which made swipes feel sticky. The browser's own
 * momentum and snapping are off during the glide so they can't fight it or skip clips.
 */
const glides = new WeakMap<HTMLElement, number>();
function stopGlide(b: HTMLElement) {
  const id = glides.get(b);
  if (id !== undefined) cancelAnimationFrame(id);
  glides.delete(b);
  b.style.overflowY = "";
  b.style.scrollSnapType = "";
}
function glideTo(b: HTMLElement, top: number) {
  stopGlide(b);
  const from = b.scrollTop;
  const to = Math.max(0, Math.min(top, b.scrollHeight - b.clientHeight));
  const dist = to - from;
  if (Math.abs(dist) < 1 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    b.scrollTop = to;
    return;
  }
  const dur = Math.min(300, 150 + (160 * Math.abs(dist)) / b.clientHeight);
  b.style.overflowY = "hidden";
  b.style.scrollSnapType = "none";
  const t0 = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / dur);
    b.scrollTop = from + dist * (1 - Math.pow(1 - t, 3)); // ease-out
    if (t < 1) glides.set(b, requestAnimationFrame(step));
    else stopGlide(b);
  };
  glides.set(b, requestAnimationFrame(step));
}

/**
 * The highlights feed, like TikTok:
 * - one clip per screen; each swipe, wheel gesture or arrow key moves exactly one clip;
 * - Latest and Following sit side by side and both stay loaded, so swiping sideways
 *   (or ← →) switches instantly and each tab keeps your place.
 */
// Your place in the feed, kept while you visit other tabs (like Instagram and TikTok): the clips
// you'd loaded and the one you were on. Used if you come back within 15 minutes; otherwise fresh.
type Saved = { clips: Clip[]; done: boolean; scrollTop: number };
const KEEP_MS = 15 * 60 * 1000;
let memory: { me: string | null; at: number; cols: Partial<Record<Tab, Saved>> } | null = null;
let lastTab: Tab = "latest";
const remembered = (me: string | null) => (memory && memory.me === me && Date.now() - memory.at < KEEP_MS ? memory : null);

export default function FeedList({ initial, me, following }: { initial: Clip[]; me: string | null; following: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const canSwitch = !!me; // Following needs an account
  const tabs = canSwitch ? TABS : (["latest"] as Tab[]);
  const [mem] = useState(() => remembered(me));
  const startTab: Tab = mem && tabs.includes(lastTab) && !following ? lastTab : following && canSwitch ? "following" : "latest";

  // A fresh first page from the server (for example, coming back to Highlights) starts over.
  const [gen, setGen] = useState(0);
  const [tab, setTab] = useState<Tab>(startTab);
  const [prevInitial, setPrevInitial] = useState(initial);
  const [restore, setRestore] = useState(!!mem);
  if (initial !== prevInitial) {
    // a refresh brought a new first page: start over from it
    setPrevInitial(initial);
    setTab(following && canSwitch ? "following" : "latest");
    setRestore(false);
    setGen((g) => g + 1);
  }
  useEffect(() => {
    lastTab = tab;
  }, [tab]);

  // Tap the Clips tab while you're on it: back to the first clip; tap again at the top to refresh.
  useEffect(() => {
    const onReselect = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== "/") return;
      const b = boxes[tabRef.current].current;
      if (b && b.scrollTop > 4) glideTo(b, 0);
      else { memory = null; router.refresh(); }
    };
    window.addEventListener("tab-reselect", onReselect);
    return () => window.removeEventListener("tab-reselect", onReselect);
  }, [router]); // eslint-disable-line react-hooks/exhaustive-deps

  const track = useRef<HTMLDivElement>(null);
  const latestBox = useRef<HTMLDivElement>(null);
  const followingBox = useRef<HTMLDivElement>(null);
  const boxes: Record<Tab, RefObject<HTMLDivElement | null>> = { latest: latestBox, following: followingBox };
  const tabRef = useRef(tab);
  useEffect(() => { tabRef.current = tab; }, [tab]);

  // The other tab starts loading a moment after the first clip, so it's ready before you swipe.
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setWarm(true), 1200);
    return () => window.clearTimeout(t);
  }, [gen]);

  const place = (t: Tab, animate: boolean) => {
    const el = track.current;
    if (!el) return;
    el.style.transition = animate ? "transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1)" : "none";
    el.style.transform = `translateX(${-TABS.indexOf(t) * (100 / tabs.length)}%)`;
  };
  const go = (t: Tab) => {
    if (!tabs.includes(t)) return;
    place(t, true);
    if (t === tabRef.current) return;
    tabRef.current = t;
    setTab(t);
    // Keep the address in step (no reload): /?feed=following or /
    window.history.replaceState(null, "", t === "following" ? `${pathname}?feed=following` : pathname);
  };
  const goRef = useRef(go);
  useEffect(() => { goRef.current = go; });
  useEffect(() => { place(tabRef.current, false); }, [gen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Touch: up/down moves one clip in the current tab; a clearly sideways swipe switches tabs,
  // with the whole feed following your finger.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let startX = 0;
    let startY = 0;
    let startT = 0;
    let startPage = 0;
    let axis: "x" | "y" | null = null;
    let dx = 0;
    // Recent finger positions, so a flick is judged by its speed as you let go
    // (not averaged over the whole touch, which let small wiggles count as flicks).
    let samples: { x: number; y: number; t: number }[] = [];
    const releaseSpeed = (t: number, x: number, y: number) => {
      const old = samples.find((p) => t - p.t <= 90) ?? samples[0];
      if (!old || t - old.t < 8) return { vx: 0, vy: 0 };
      return { vx: (x - old.x) / (t - old.t), vy: (old.y - y) / (t - old.t) }; // vy > 0 = moving up
    };
    const box = () => boxes[tabRef.current].current;
    const onStart = (e: TouchEvent) => {
      const b = box();
      if (!b) return;
      stopGlide(b); // a new swipe mid-glide takes over right away
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startT = performance.now();
      startPage = pageOf(b);
      axis = null;
      dx = 0;
      samples = [{ x: startX, y: startY, t: startT }];
    };
    const onMove = (e: TouchEvent) => {
      const t = e.touches[0];
      const now = performance.now();
      samples.push({ x: t.clientX, y: t.clientY, t: now });
      while (samples.length > 2 && now - samples[0].t > 120) samples.shift();
      const mx = t.clientX - startX;
      const my = t.clientY - startY;
      if (!axis && Math.hypot(mx, my) > 10) axis = canSwitch && Math.abs(mx) > Math.abs(my) * 1.3 ? "x" : "y";
      if (axis !== "x") return;
      // Past the first or last tab, resist like a rubber band.
      const i = TABS.indexOf(tabRef.current);
      const edge = (i === 0 && mx > 0) || (i === TABS.length - 1 && mx < 0);
      dx = edge ? mx * 0.25 : mx;
      el.style.transition = "none";
      el.style.transform = `translateX(calc(${-i * (100 / tabs.length)}% + ${dx}px))`;
    };
    const onEnd = (e: TouchEvent) => {
      const b = box();
      if (!b) return;
      const end = e.changedTouches[0];
      const { vx, vy } = end ? releaseSpeed(performance.now(), end.clientX, end.clientY) : { vx: 0, vy: 0 };
      if (axis === "x") {
        // a flick that's still moving the same way as you let go
        const fast = Math.abs(vx) > 0.35 && Math.sign(vx) === Math.sign(dx);
        const i = TABS.indexOf(tabRef.current);
        const next = Math.abs(dx) > (el.clientWidth / tabs.length) * 0.2 || (fast && Math.abs(dx) > 30) ? i - Math.sign(dx) : i;
        goRef.current(TABS[Math.min(tabs.length - 1, Math.max(0, next))]);
        axis = null;
        return;
      }
      const dy = startY - (e.changedTouches[0]?.clientY ?? startY); // positive = swiped up = next clip
      if (Math.abs(dy) < 6) return; // a tap, not a swipe
      const h = b.clientHeight;
      // Next clip if the finger was flicking that way as it lifted (and moved enough to mean it),
      // or if it was dragged about a fifth of the screen. Small wiggles during a tap stay put.
      const fast = Math.abs(vy) > 0.25 && Math.sign(vy) === Math.sign(dy) && Math.abs(dy) > 24;
      const far = Math.abs(dy) > h * 0.2;
      const lastPage = Math.ceil((b.scrollHeight - h) / h);
      const target = Math.min(lastPage, Math.max(0, startPage + (fast || far ? Math.sign(dy) : 0)));
      glideTo(b, target * h);
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    el.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [canSwitch, tabs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard: ↓ ↑ (or j k, Page Down/Up) move one clip; ← → switch tabs.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const b = boxes[tabRef.current].current;
      const t = e.target as HTMLElement | null;
      if (!b || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (document.body.style.overflow === "hidden") return; // comments are open
      if (canSwitch && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        e.preventDefault();
        goRef.current(e.key === "ArrowRight" ? "following" : "latest");
        return;
      }
      const dir = ["ArrowDown", "PageDown", "j"].includes(e.key) ? 1 : ["ArrowUp", "PageUp", "k"].includes(e.key) ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      glideTo(b, (pageOf(b) + dir) * b.clientHeight);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canSwitch]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {canSwitch && (
        <nav aria-label="Feed" className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 gap-6 text-[15px] font-bold [text-shadow:0_1px_3px_rgba(0,0,0,0.5)] md:top-4">
          {TABS.map((t) => (
            <button key={t} type="button" onClick={() => go(t)} aria-current={tab === t ? "page" : undefined}
              className={`border-b-2 pb-1 transition-colors ${tab === t ? "border-white text-white" : "border-transparent text-white/60 hover:text-white"}`}>
              {LABEL[t]}
            </button>
          ))}
        </nav>
      )}
      <div ref={track} className="flex h-full touch-pan-y" style={{ width: `${tabs.length * 100}%`, transform: `translateX(${-TABS.indexOf(startTab) * (100 / tabs.length)}%)` }}>
        {tabs.map((t) => (
          <FeedColumn
            key={`${gen}-${t}`}
            tab={t}
            box={boxes[t]}
            initial={t === startTab ? initial : null}
            saved={restore ? mem?.cols[t] ?? null : null}
            me={me}
            active={tab === t}
            load={warm || tab === t}
            onSwitch={canSwitch ? () => goRef.current(t === "latest" ? "following" : "latest") : undefined}
          />
        ))}
      </div>
    </>
  );
}

/** One tab's clips: its own scroll position, paging, and "load more". */
function FeedColumn({ tab, box, initial, saved, me, active, load, onSwitch }: {
  tab: Tab; box: RefObject<HTMLDivElement | null>; initial: Clip[] | null; saved: Saved | null; me: string | null;
  active: boolean; load: boolean; onSwitch?: () => void;
}) {
  const [clips, setClips] = useState<Clip[] | null>(saved?.clips ?? initial);
  const [done, setDone] = useState(saved ? saved.done : initial ? initial.length < FEED_PAGE : false);
  const restored = !!saved;

  // Back where you were: same clip, no jump.
  useLayoutEffect(() => {
    if (saved && box.current) box.current.scrollTop = saved.scrollTop;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Remember this tab's clips and position for when you come back. The position is noted as you
  // scroll (by the time the page closes, the browser already reports 0).
  const latest = useRef({ clips, done, scrollTop: saved?.scrollTop ?? 0 });
  useEffect(() => { latest.current.clips = clips; latest.current.done = done; }, [clips, done]);
  // Once the Latest feed has settled, keep its first clips on the phone for an instant next launch.
  useEffect(() => {
    if (tab !== "latest" || !active || !clips?.length) return;
    const t = setTimeout(() => rememberMedia(clips.slice(0, 3).flatMap((c) => [c.video_url, c.poster_url])), 4000);
    return () => clearTimeout(t);
  }, [tab, active, clips]);
  useEffect(() => {
    const b = box.current;
    const onScroll = () => { if (b) latest.current.scrollTop = b.scrollTop; };
    b?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      b?.removeEventListener("scroll", onScroll);
      const { clips: cs, done: d, scrollTop } = latest.current;
      if (!cs) return;
      if (!memory || memory.me !== me) memory = { me, at: Date.now(), cols: {} };
      memory.at = Date.now();
      memory.cols[tab] = { clips: cs, done: d, scrollTop };
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);

  // First page for the tab that wasn't loaded by the server.
  useEffect(() => {
    if (clips !== null || !load || busy.current) return;
    busy.current = true;
    fetchFeed(tab)
      .then((c) => { setClips(c); setDone(c.length < FEED_PAGE); })
      .catch(() => setFailed(true))
      .finally(() => { busy.current = false; });
  }, [clips, load, tab]);

  // Next page, a couple of clips before the end.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !clips?.length || done) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || busy.current) return;
        busy.current = true;
        setFailed(false);
        fetchFeed(tab, clips[clips.length - 1].created_at)
          .then((more) => {
            setClips((cs) => [...(cs ?? []), ...more.filter((m) => !(cs ?? []).some((c) => c.id === m.id))]);
            if (more.length < FEED_PAGE) setDone(true);
          })
          .catch(() => setFailed(true))
          .finally(() => { busy.current = false; });
      },
      { root: box.current, rootMargin: "200% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [clips, done, tab, box]);

  // Mouse wheel and trackpad: one gesture moves exactly one clip; leftover trackpad momentum
  // is swallowed until it settles.
  useEffect(() => {
    const b = box.current;
    if (!b) return;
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
      const page = pageOf(b) + Math.sign(acc);
      acc = 0;
      glideTo(b, page * b.clientHeight);
      lockUntil = now + 450;
    };
    b.addEventListener("wheel", onWheel, { passive: false });
    return () => { b.removeEventListener("wheel", onWheel); window.clearTimeout(reset); };
  }, [box]);

  return (
    <FeedRoot.Provider value={{ root: box, active }}>
      <div
        ref={box}
        aria-hidden={!active}
        inert={!active}
        className="h-full min-w-0 flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {clips === null ? (
          <div className="grid h-full place-items-center">
            {failed ? (
              <button type="button" className="text-sm font-semibold text-white underline" onClick={() => { setFailed(false); setClips(null); }}>
                Couldn&apos;t load. Try again
              </button>
            ) : (
              <span className="h-7 w-7 animate-spin rounded-full border-2 border-white/25 border-t-white" aria-label="Loading highlights" />
            )}
          </div>
        ) : clips.length === 0 && tab === "following" && me ? (
          <FollowingEmpty onRefresh={() => setClips(null)} onSwitch={onSwitch} />
        ) : clips.length === 0 ? (
          <div className="grid h-full snap-start place-items-center px-6 text-center text-white">
            <div className="max-w-[460px]">
              <p className="display-sm">{tab === "following" ? "Nothing from players you follow yet" : "No highlights yet"}</p>
              <p className="mt-2 text-white/65">
                {tab === "following" ? "Follow players from their profile and their new clips show up here." : "Post the first clip and it shows up here for everyone."}
              </p>
              {tab === "following" ? (
                <Link href="/search" className="btn mt-5 bg-white text-ink hover:bg-white/85">Find players</Link>
              ) : (
                <Link href={me ? "/upload" : "/login?mode=signup"} className="btn mt-5 bg-white text-ink hover:bg-white/85">Post a clip</Link>
              )}
              {onSwitch && (
                <button type="button" onClick={onSwitch} className="mt-6 block w-full text-sm text-white/55 hover:text-white">
                  {tab === "following" ? "Swipe right for Latest" : "Swipe left for Following"}
                </button>
              )}
            </div>
          </div>
        ) : (
          // The first clip of the tab you land on starts loading from the page itself, before the app's code is ready.
          clips.map((c, i) => <ClipCard key={c.id} clip={c} me={me} variant="feed" priority={i === 0 && active && initial !== null && !restored} />)
        )}
        {clips && clips.length > 0 && !done && (
          <div ref={sentinel} className="flex h-24 snap-end items-center justify-center" aria-live="polite">
            {failed ? (
              <button type="button" className="text-sm font-semibold text-white underline" onClick={() => { setFailed(false); setClips((c) => (c ? [...c] : c)); }}>
                Couldn&apos;t load more. Try again
              </button>
            ) : (
              <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/25 border-t-white" aria-label="Loading more highlights" />
            )}
          </div>
        )}
        {done && clips && clips.length > 1 && <p className="flex h-24 snap-end items-center justify-center text-sm text-white/55">You&apos;re all caught up.</p>}
      </div>
    </FeedRoot.Provider>
  );
}
