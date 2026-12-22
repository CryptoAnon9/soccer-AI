"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check, Download, Film, Lock, Play, Trash2 } from "lucide-react";

export type PickClip = { id: string; poster_url: string | null; visibility: "public" | "private"; caption: string | null };
type Reel = { id: string; status: "making" | "ready" | "failed"; visibility: "public" | "private"; error: string | null; seconds: number | null; created_at: string; video_url: string | null; poster_url: string | null; clips: number };

/** Pick 2-8 clips in order, add a line for the title card, and Wazza makes the reel. */
export default function ReelMaker({ athleteId, name, clips, initialReels, notice }: { athleteId: string; name: string; clips: PickClip[]; initialReels: Reel[]; notice?: string }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [subtitle, setSubtitle] = useState("");
  const [reels, setReels] = useState<Reel[]>(initialReels);
  const [error, setError] = useState<string | null>(notice ?? null);
  const [starting, setStarting] = useState(false);
  const making = reels.some((r) => r.status === "making");

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 8 ? p : [...p, id]));

  const refresh = useCallback(async () => {
    const r = await fetch(`/api/reels?athlete=${athleteId}`).then((x) => x.json()).catch(() => null);
    if (r?.reels) setReels(r.reels);
  }, [athleteId]);

  // While one is being made, check every few seconds (it takes about a minute).
  useEffect(() => {
    if (!making) return;
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [making, refresh]);

  async function start() {
    setError(null);
    setStarting(true);
    const res = await fetch("/api/reels", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ athleteId, postIds: picked, subtitle }) });
    const j = await res.json().catch(() => ({}));
    setStarting(false);
    if (!res.ok) return setError(j.error ?? "Couldn't start the reel.");
    setPicked([]);
    setSubtitle("");
    await refresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remove(id: string) {
    if (!confirm("Delete this reel? Your clips stay.")) return;
    await fetch(`/api/reels/${id}`, { method: "DELETE" });
    setReels((r) => r.filter((x) => x.id !== id));
  }

  const hasPrivate = picked.some((id) => clips.find((c) => c.id === id)?.visibility === "private");

  return (
    <div className="space-y-8">
      {reels.length > 0 && (
        <section className="space-y-3" aria-labelledby="reels-h">
          <h2 id="reels-h" className="display-sm">Your reels</h2>
          <ul className="space-y-3">
            {reels.map((r) => (
              <li key={r.id} className="panel flex items-center gap-4 p-3">
                <Link href={r.status === "ready" ? `/reels/${r.id}` : "#"} className="relative grid h-24 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-ink text-white" aria-label="Watch reel">
                  {r.poster_url
                    ? <img src={r.poster_url} alt="" className="h-full w-full object-cover" /> // eslint-disable-line @next/next/no-img-element
                    : r.status === "making" ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <Film size={20} />}
                  {r.status === "ready" && <Play size={18} className="absolute fill-white" />}
                </Link>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{r.status === "making" ? "Making your reel…" : r.status === "failed" ? "Couldn't make this reel" : `${r.clips} clips${r.seconds ? ` · ${Math.round(r.seconds)}s` : ""}`}</p>
                  <p className="text-sm text-ink-soft">
                    {r.status === "making" ? "Usually about a minute. You'll get a notification when it's ready." : r.status === "failed" ? r.error ?? "Try again." : r.visibility === "public" ? "Shareable link" : <><Lock size={12} className="inline" /> Only your family can watch (has a private clip)</>}
                  </p>
                  {r.status === "ready" && (
                    <div className="mt-1.5 flex flex-wrap gap-x-4 text-sm font-semibold">
                      <Link href={`/reels/${r.id}`} className="text-kit">Watch and share</Link>
                      {r.video_url && <a href={r.video_url} download={`${name.replace(/[^A-Za-z0-9]+/g, "-")}-highlights.mp4`} className="inline-flex items-center gap-1 text-ink-soft hover:text-ink"><Download size={14} /> Download</a>}
                    </div>
                  )}
                </div>
                <button type="button" onClick={() => remove(r.id)} aria-label="Delete reel" className="icon-btn shrink-0 text-ink-soft"><Trash2 size={17} /></button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-4" aria-labelledby="pick-h">
        <div>
          <h2 id="pick-h" className="display-sm">Pick your clips</h2>
          <p className="text-sm text-ink-soft">Tap 2 to 8 clips in the order they should play. Each clip&apos;s trim is used. Best reels are short: 60 to 90 seconds.</p>
        </div>
        {clips.length < 2 ? (
          <p className="notice">Post at least two clips to make a reel.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {clips.map((c) => {
              const n = picked.indexOf(c.id) + 1;
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => toggle(c.id)} aria-pressed={n > 0} aria-label={`${n > 0 ? `Clip ${n}. ` : ""}${c.caption ?? "Clip"}`}
                    className={`relative block aspect-[9/16] w-full overflow-hidden rounded-xl bg-ink transition-transform active:scale-[0.97] ${n ? "ring-4 ring-ink ring-offset-2" : ""}`}>
                    {c.poster_url
                      ? <img src={c.poster_url} alt="" loading="lazy" className={`h-full w-full object-cover ${n ? "" : "opacity-90"}`} /> // eslint-disable-line @next/next/no-img-element
                      : <span className="grid h-full place-items-center text-white/40"><Play size={22} /></span>}
                    <span className={`absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full border-2 text-sm font-extrabold ${n ? "border-white bg-white text-ink" : "border-white/80 bg-black/30 text-transparent"}`}>{n || <Check size={14} />}</span>
                    {c.visibility === "private" && <Lock size={13} className="absolute bottom-2 left-2 text-white" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <label className="block">
          <span className="label">Line under the name (optional)</span>
          <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} maxLength={80} placeholder="Left foot, vision, never stops running" className="input" />
          <span className="hint block">The title card already shows {name}, age group, positions and class year if you added one.</span>
        </label>
        {hasPrivate && <p className="text-sm text-ink-soft"><Lock size={12} className="inline" /> This reel includes a private clip, so only your family will be able to watch it. You can still download it.</p>}
        {error && <p className="notice-red" role="alert">{error}</p>}
        <button type="button" className="btn w-full py-3 text-base" disabled={picked.length < 2 || starting || making} onClick={start}>
          {starting ? "Starting…" : making ? "Finishing your last reel first…" : picked.length < 2 ? "Pick at least 2 clips" : `Make reel with ${picked.length} clips`}
        </button>
      </section>
    </div>
  );
}
