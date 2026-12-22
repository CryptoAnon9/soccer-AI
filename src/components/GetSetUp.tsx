"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ChevronRight, X } from "lucide-react";
import type { SetupStep } from "@/lib/setupSteps";

const KEY = "wz-setup-hidden";
const listeners = new Set<() => void>();
const hiddenFor = () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };

/**
 * Low-key "Ideas to try" for new accounts, at the bottom of the You page. Only lists what they
 * haven't done yet; nothing here is required. Can be hidden for good.
 */
export default function GetSetUp({ userId, steps }: { userId: string; steps: SetupStep[] }) {
  const hidden = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, hiddenFor, () => "") === userId;
  const todo = steps.filter((s) => !s.done);
  if (hidden || todo.length === 0) return null;

  function hide() {
    try { localStorage.setItem(KEY, userId); } catch { /* private mode */ }
    listeners.forEach((l) => l());
  }

  return (
    <section aria-labelledby="ideas-h" className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 id="ideas-h" className="text-sm font-bold text-ink-soft">Ideas to try</h2>
        <button type="button" onClick={hide} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft hover:text-ink">
          <X size={14} /> Hide
        </button>
      </div>
      <ul className="panel divide-y divide-line overflow-hidden">
        {todo.map((s) => (
          <li key={s.key}>
            <Link href={s.href} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-field/60 active:bg-field">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{s.title}</span>
                <span className="block text-sm text-ink-soft">{s.text}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-ink-soft" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
