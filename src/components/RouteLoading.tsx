"use client";

import { usePathname } from "next/navigation";

/**
 * Shown the instant you tap a tab, while the page loads, so the app never seems to ignore a tap.
 * The clip feed gets a black screen like the real feed; other pages get a light outline.
 */
export default function RouteLoading() {
  const path = usePathname();
  if (path === "/") {
    return (
      <div className="grid place-items-center bg-black max-md:fixed max-md:inset-x-0 max-md:bottom-[var(--m-tab)] max-md:top-[var(--m-head)] max-md:z-10 md:h-[calc(100dvh-4rem)] md:rounded-3xl" aria-label="Loading highlights">
        <span className="h-7 w-7 animate-spin rounded-full border-2 border-white/25 border-t-white" />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-3xl animate-pulse" aria-label="Loading" aria-busy="true">
      <div className="h-9 w-56 rounded-lg bg-line" />
      <div className="mt-3 h-4 w-80 max-w-full rounded bg-line/70" />
      <div className="mt-8 space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-4 rounded-2xl border border-line bg-paper p-4">
            <div className="h-12 w-12 shrink-0 rounded-xl bg-line" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-2/5 rounded bg-line" />
              <div className="h-3 w-3/5 rounded bg-line/70" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
