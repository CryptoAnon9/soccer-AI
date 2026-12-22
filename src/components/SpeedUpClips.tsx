"use client";

import { useState } from "react";
import { adminSpeedUpOldClips } from "@/app/actions";

/** Admin: makes quick-start copies for clips posted before they existed, one at a time. */
export default function SpeedUpClips() {
  const [state, setState] = useState<{ running: boolean; done: number; failed: number; remaining: number | null; error?: string }>({ running: false, done: 0, failed: 0, remaining: null });

  async function go() {
    setState({ running: true, done: 0, failed: 0, remaining: null });
    const skip: string[] = [];
    let done = 0;
    let failed = 0;
    for (;;) {
      let r: Awaited<ReturnType<typeof adminSpeedUpOldClips>>;
      try {
        r = await adminSpeedUpOldClips(skip);
      } catch {
        setState({ running: false, done, failed, remaining: null, error: "Stopped: the server didn't answer. Tap again to carry on." });
        return;
      }
      if (r.error) return setState({ running: false, done, failed, remaining: null, error: r.error });
      if (r.done) done++;
      if (r.failed) { failed++; skip.push(r.failed); }
      setState({ running: r.remaining > 0, done, failed, remaining: r.remaining });
      if (r.remaining === 0 || (!r.done && !r.failed)) return;
    }
  }

  const { running, done, failed, remaining, error } = state;
  return (
    <div className="panel space-y-3 p-5">
      <p className="text-ink-soft">
        New clips get a small quick-start copy automatically, so they begin playing almost instantly. Clips posted before that need one made once.
      </p>
      <button type="button" className="btn" disabled={running} onClick={go}>
        {running ? "Working…" : "Speed up older clips"}
      </button>
      {(running || remaining !== null || error) && (
        <p className="text-sm font-semibold" aria-live="polite">
          {error ?? (remaining === 0 ? `All done. ${done} sped up${failed ? `, ${failed} couldn't be converted` : ""}.` : `${done} done${failed ? `, ${failed} failed` : ""}${remaining !== null ? `, ${remaining} to go` : ""}. Keep this page open.`)}
        </p>
      )}
    </div>
  );
}
