"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Check, ChevronRight, X } from "lucide-react";
import type { SetupStep } from "@/lib/setupSteps";

const KEY = "wz-setup-hidden";
const listeners = new Set<() => void>();
const hiddenFor = () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };

/** "Get set up" checklist for new accounts. Ticks itself off; can be hidden. */
export default function GetSetUp({ userId, steps }: { userId: string; steps: SetupStep[] }) {
  const hidden = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, hiddenFor, () => "") === userId;
  const done = steps.filter((s) => s.done).length;
  if (hidden || done === steps.length) return null;
  const next = steps.find((s) => !s.done);

  function hide() {
    try { localStorage.setItem(KEY, userId); } catch { /* private mode */ }
    listeners.forEach((l) => l());
  }

  return (
    <section className="panel overflow-hidden" aria-labelledby="setup-h">
      <div className="flex items-start gap-3 p-5 pb-3">
        <div className="min-w-0 flex-1">
          <h2 id="setup-h" className="display-sm">Get set up</h2>
          <p className="text-sm text-ink-soft">{done} of {steps.length} done</p>
        </div>
        <button type="button" onClick={hide} aria-label="Hide checklist" className="icon-btn -mr-2 -mt-1 text-ink-soft"><X size={18} /></button>
      </div>
      <div className="mx-5 mb-2 h-1.5 overflow-hidden rounded-full bg-field" aria-hidden>
        <div className="h-full rounded-full bg-ink transition-[width] duration-500" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ol>
        {steps.map((s) => (
          <li key={s.key}>
            {s.done ? (
              <div className="flex items-center gap-3 px-5 py-3 text-ink-soft">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-white"><Check size={15} strokeWidth={3} /></span>
                <span className="font-semibold line-through decoration-1">{s.title}</span>
              </div>
            ) : (
              <Link href={s.href} className={`flex items-center gap-3 px-5 py-3 transition-colors hover:bg-field/60 active:bg-field ${s === next ? "bg-field/50" : ""}`}>
                <span className="h-7 w-7 shrink-0 rounded-full border-2 border-line" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{s.title}</span>
                  <span className="block text-sm text-ink-soft">{s.text}</span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-ink-soft" />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
