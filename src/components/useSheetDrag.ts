"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";

const PHONE = () => window.innerWidth < 1024; // on desktop the sheet is a side panel, not a bottom sheet
const REDUCED = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

/**
 * Bottom-sheet behavior like Instagram and TikTok comments:
 *   - drag the sheet down (from its handle/header, or from its list when the list is scrolled
 *     to the top) and it follows your finger;
 *   - let go past a quarter of its height, or with a downward flick, and it slides away;
 *     otherwise it springs back.
 * Returns `close()`, which slides the sheet out before calling onClose (use it for the
 * X button and the backdrop too, so every way of closing looks the same).
 */
export function useSheetDrag(
  open: boolean,
  onClose: () => void,
  sheet: RefObject<HTMLElement | null>,
  scroller: RefObject<HTMLElement | null>,
  backdrop: RefObject<HTMLElement | null>,
) {
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const close = useCallback(() => {
    const el = sheet.current;
    if (closing.current) return;
    if (!el || !PHONE() || REDUCED()) return onCloseRef.current();
    closing.current = true;
    el.style.animation = "none";
    el.style.transition = `transform 220ms ${EASE}`;
    el.style.transform = "translateY(100%)";
    const bd = backdrop.current;
    if (bd) {
      bd.style.animation = "none";
      bd.style.transition = "opacity 220ms ease-out";
      bd.style.opacity = "0";
    }
    window.setTimeout(() => {
      closing.current = false;
      onCloseRef.current();
    }, 220);
  }, [sheet, backdrop]);

  useEffect(() => {
    const el = sheet.current;
    if (!open || !el) return;
    let startX = 0;
    let startY = 0;
    let decided = false;
    let dragging = false;
    let fromList = false;
    let dy = 0;
    let samples: { y: number; t: number }[] = [];

    const setPos = (y: number, animate: boolean) => {
      el.style.animation = "none";
      el.style.transition = animate ? `transform 220ms ${EASE}` : "none";
      el.style.transform = y ? `translateY(${y}px)` : "";
      const bd = backdrop.current;
      if (bd) {
        bd.style.animation = "none";
        bd.style.transition = animate ? "opacity 220ms ease-out" : "none";
        bd.style.opacity = String(Math.max(0, 1 - y / el.offsetHeight));
      }
    };

    const onStart = (e: TouchEvent) => {
      if (!PHONE() || closing.current || e.touches.length > 1) return;
      const target = e.target as HTMLElement;
      // typing in the comment box never drags the sheet
      if (target.closest("input, textarea, select")) { decided = true; dragging = false; return; }
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      decided = false;
      dragging = false;
      dy = 0;
      fromList = !!scroller.current?.contains(target);
      samples = [{ y: startY, t: performance.now() }];
    };

    const onMove = (e: TouchEvent) => {
      if (decided && !dragging) return;
      const t = e.touches[0];
      const my = t.clientY - startY;
      const mx = t.clientX - startX;
      const now = performance.now();
      samples.push({ y: t.clientY, t: now });
      while (samples.length > 2 && now - samples[0].t > 120) samples.shift();
      if (!decided) {
        if (Math.hypot(mx, my) < 6) return;
        decided = true;
        // Only a downward, mostly-vertical drag moves the sheet, and from the list only when
        // it's already at the top (otherwise the list just scrolls, as you'd expect).
        dragging = my > 0 && Math.abs(my) > Math.abs(mx) && (!fromList || (scroller.current?.scrollTop ?? 0) <= 0);
        if (!dragging) return;
      }
      e.preventDefault(); // keep the list (and the page behind) from scrolling while dragging
      dy = Math.max(0, my);
      setPos(dy, false);
    };

    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      // Speed over the last few movements; if the finger rested before lifting, it's not a flick.
      const now = performance.now();
      const last = samples[samples.length - 1];
      const old = samples.find((p) => last.t - p.t <= 90) ?? samples[0];
      const v = last && old && last.t > old.t && now - last.t < 100 ? (last.y - old.y) / (last.t - old.t) : 0; // px/ms, + = down
      if (dy > el.offsetHeight * 0.25 || (v > 0.3 && dy > 30)) close();
      else setPos(0, true);
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd, { passive: true });
    el.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [open, sheet, scroller, backdrop, close]);

  return close;
}
