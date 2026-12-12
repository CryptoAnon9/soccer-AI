"use client";

import { useState, useTransition } from "react";
import { Award } from "lucide-react";
import { setEndorsement } from "@/app/actions";
import { SKILLS } from "@/lib/constants";

/** Verified coaches pick the skills they vouch for. */
export default function EndorsePanel({ athleteId, mine }: { athleteId: string; mine: string[] }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(new Set(mine));
  const [, start] = useTransition();
  if (!open) return <button type="button" className="btn-ghost w-full" onClick={() => setOpen(true)}><Award size={18} /> Endorse skills</button>;
  return (
    <div className="panel space-y-3 p-4">
      <p className="text-sm font-semibold">Which skills can you vouch for? Families see your name next to each one.</p>
      <div className="flex flex-wrap gap-2">
        {Object.entries(SKILLS).map(([k, label]) => {
          const on = picked.has(k);
          return (
            <button key={k} type="button" aria-pressed={on}
              onClick={() => {
                const next = new Set(picked);
                if (on) next.delete(k); else next.add(k);
                setPicked(next);
                start(() => setEndorsement(athleteId, k, !on));
              }}
              className={`pick ${on ? "border-kit bg-kit text-white" : ""}`}>{label}</button>
          );
        })}
      </div>
      <button type="button" className="text-sm font-semibold text-kit" onClick={() => setOpen(false)}>Done</button>
    </div>
  );
}
