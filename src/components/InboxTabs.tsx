"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ConversationRow } from "@/lib/messages";
import InboxList from "@/components/InboxList";

const TABS = ["messages", "requests"] as const;
type Tab = (typeof TABS)[number];

/** Chats and Requests side by side: tap a tab or swipe left/right between them. */
export default function InboxTabs({ chats, requests, me, isCoach, role, initial }: {
  chats: ConversationRow[]; requests: ConversationRow[]; me: string; isCoach: boolean; role?: string; initial: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initial);
  const idx = TABS.indexOf(tab);
  const wrap = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const [height, setHeight] = useState<number | undefined>(undefined);
  const drag = useRef<{ x: number; y: number; axis: "x" | "y" | null; dx: number; t: number } | null>(null);

  useEffect(() => setTab(initial), [initial]);

  // the box is as tall as the visible list, so the hidden one doesn't add empty scroll space
  useLayoutEffect(() => {
    const el = panels.current[idx];
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    setHeight(el.offsetHeight);
    return () => ro.disconnect();
  }, [idx]);

  function go(t: Tab) {
    setTab(t);
    window.history.replaceState(null, "", t === "requests" ? "/messages?tab=requests" : "/messages");
  }

  function onStart(e: React.TouchEvent) {
    const p = e.touches[0];
    drag.current = { x: p.clientX, y: p.clientY, axis: null, dx: 0, t: Date.now() };
  }
  function onMove(e: React.TouchEvent) {
    const d = drag.current, el = track.current;
    if (!d || !el) return;
    const p = e.touches[0];
    const dx = p.clientX - d.x, dy = p.clientY - d.y;
    if (!d.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      d.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      // while swiping, show both lists at their own height
      if (d.axis === "x") setHeight(undefined);
    }
    if (d.axis !== "x") return;
    // rubber band past the first and last tab
    const atEdge = (idx === 0 && dx > 0) || (idx === TABS.length - 1 && dx < 0);
    d.dx = atEdge ? dx * 0.25 : dx;
    el.style.transition = "none";
    el.style.transform = `translateX(calc(-${(idx * 100) / TABS.length}% + ${d.dx}px))`;
  }
  function onEnd() {
    const d = drag.current, el = track.current, w = wrap.current?.offsetWidth ?? 1;
    drag.current = null;
    if (!d || d.axis !== "x" || !el) return;
    const fast = Math.abs(d.dx) / Math.max(1, Date.now() - d.t) > 0.4;
    let next = idx;
    if ((d.dx < -w * 0.25 || (fast && d.dx < -30)) && idx < TABS.length - 1) next = idx + 1;
    if ((d.dx > w * 0.25 || (fast && d.dx > 30)) && idx > 0) next = idx - 1;
    // hand the position back to the CSS transition, which glides to the chosen tab
    el.style.transition = "";
    el.style.transform = `translateX(-${(next * 100) / TABS.length}%)`;
    if (next !== idx) go(TABS[next]);
    else setHeight(panels.current[idx]?.offsetHeight);
  }

  const counts = { messages: chats.filter((c) => c.unread).length, requests: requests.length };

  return (
    <>
      <nav aria-label="Inbox" className="mt-4 flex gap-6 border-b border-line text-[15px] font-bold">
        {TABS.map((t) => (
          <button key={t} type="button" onClick={() => go(t)} aria-current={tab === t ? "page" : undefined}
            className={`-mb-px flex items-center gap-2 border-b-2 pb-2.5 ${tab === t ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}>
            {t === "messages" ? "Chats" : "Requests"}
            {counts[t] > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1.5 text-[11px] text-white">{counts[t]}</span>}
          </button>
        ))}
      </nav>
      <div ref={wrap} className="-mx-1 overflow-hidden px-1 [touch-action:pan-y]" style={{ height }}
        onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd} onTouchCancel={onEnd}>
        <div ref={track} className="flex items-start transition-transform duration-[260ms] ease-[cubic-bezier(.2,.8,.2,1)]"
          style={{ width: `${TABS.length * 100}%`, transform: `translateX(-${(idx * 100) / TABS.length}%)` }}>
          {TABS.map((t, i) => (
            <div key={t} ref={(el) => { panels.current[i] = el; }} className="min-h-[50vh] px-1" style={{ width: `${100 / TABS.length}%` }} aria-hidden={i !== idx}>
              {t === "requests" && requests.length > 0 && (
                <p className="mt-4 text-sm text-ink-soft">People you haven&apos;t talked to yet. They won&apos;t know you&apos;ve seen their message unless you reply.</p>
              )}
              <InboxList rows={t === "requests" ? requests : chats} me={me} tab={t} isCoach={isCoach} role={role} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
