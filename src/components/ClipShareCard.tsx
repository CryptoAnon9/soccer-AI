"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Lock, Play } from "lucide-react";
import { ageGroup } from "@/lib/constants";

type Preview = { available: boolean; id?: string; caption?: string | null; private?: boolean; player?: string | null; birth_year?: number | null; positions?: string[]; poster_url?: string | null };
const cache = new Map<string, Promise<Preview>>();
const load = (id: string) => {
  if (!cache.has(id)) cache.set(id, fetch(`/api/clips/${id}/preview`).then((r) => r.json()).catch(() => ({ available: false })));
  return cache.get(id)!;
};

/** A clip someone sent in a chat: preview image, player and caption. Tap to watch. */
export default function ClipShareCard({ id, mine }: { id: string; mine: boolean }) {
  const [p, setP] = useState<Preview | null>(null);
  useEffect(() => {
    let alive = true;
    load(id).then((x) => alive && setP(x));
    return () => { alive = false; };
  }, [id]);

  const shell = `block w-48 overflow-hidden rounded-2xl border ${mine ? "border-ink" : "border-line"} bg-paper text-left`;
  if (!p) return <div className={`${shell} aspect-[9/14] animate-pulse bg-field`} aria-label="Loading clip" />;
  if (!p.available) {
    return <div className={`${shell} px-4 py-3 text-sm text-ink-soft`}>This clip isn&apos;t available.</div>;
  }
  return (
    <Link href={`/clips/${id}`} className={`${shell} transition-transform duration-100 active:scale-[0.98]`} aria-label={`Watch ${p.player ?? "clip"}`}>
      <div className="relative aspect-[9/12] bg-black">
        {p.poster_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.poster_url} alt="" className="h-full w-full object-cover" loading="lazy" />
        )}
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-black/55 text-white"><Play size={22} fill="currentColor" /></span>
        </span>
        {p.private && <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white"><Lock size={11} /> Private</span>}
      </div>
      <div className="space-y-0.5 px-3 py-2">
        <p className="truncate text-sm font-bold">{p.player}</p>
        <p className="truncate text-xs text-ink-soft">{[p.birth_year && ageGroup(p.birth_year), p.positions?.join("/")].filter(Boolean).join(" · ")}</p>
        {p.caption && <p className="line-clamp-2 text-xs">{p.caption}</p>}
      </div>
    </Link>
  );
}
