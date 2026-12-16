"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ArrowUpRight, CalendarDays, Globe, MapPin, RefreshCw } from "lucide-react";
import type { FindResult, WebFind } from "@/app/api/find/route";
import { resumeJob, runJob, useJob } from "@/lib/bgJobs";

type Params = { kind: string; birth_year: string; gender: string; level: string; town: string };

const KIND: Record<WebFind["kind"], string> = { tryout: "Tryout", guest: "Guest player", roster: "Roster spot", other: "Opportunity" };
const SOURCE: Record<WebFind["source"], string> = { "club site": "Club site", "league site": "League site", facebook: "Facebook", instagram: "Instagram", other: "Web" };
const LOOKING: Record<string, string> = { tryout: "tryouts", guest: "guest-player calls", roster: "open roster spots", any: "tryouts, guest play and open spots" };

/**
 * "Around the web": tryouts, guest-player calls and open spots posted on club sites, league pages
 * and public social posts near the chosen town. Starts by itself when you search with a town,
 * keeps going if you switch tabs, and reuses a recent identical search instantly.
 */
export default function WebFinds({ params, signedIn, autoStart }: { params: Params; signedIn: boolean; autoStart: boolean }) {
  const p = { ...params, kind: params.kind || "any" };
  const qs = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
  const key = `find:${qs}`;
  const job = useJob<FindResult>(p.town ? key : null);

  const start = () =>
    runJob<FindResult>(
      key,
      p,
      () =>
        fetch("/api/find", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(p) })
          .then((r) => r.json().catch(() => ({ error: "The web search couldn't finish. Try again." }))),
      (r) => !!r.error,
    );

  useEffect(() => {
    if (!p.town) return;
    // A saved result (yours, or a recent identical search) shows instantly; otherwise start one.
    resumeJob<FindResult>(key, `/api/find?${qs}`).then((found) => {
      if (found === "none" && autoStart && signedIn) start();
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const heading = (
    <div className="flex items-center gap-2">
      <Globe size={18} />
      <h2 className="text-lg font-bold">Around the web</h2>
    </div>
  );

  if (!p.town) {
    return (
      <section className="panel space-y-1.5 p-5">
        {heading}
        <p className="text-sm text-ink-soft">Add a town above and we&apos;ll also search club sites, league pages and public Facebook and Instagram posts for {LOOKING[p.kind]} nearby.</p>
      </section>
    );
  }
  if (!signedIn && !job) {
    return (
      <section className="panel space-y-3 p-5">
        {heading}
        <p className="text-sm text-ink-soft">Sign in to search club sites, league pages and public social posts for {LOOKING[p.kind]} near {p.town}.</p>
        <Link href="/login?mode=signup" className="btn">Create a free account</Link>
      </section>
    );
  }

  const result = job && job.status !== "running" ? job.result : undefined;
  return (
    <section aria-label="Around the web" aria-busy={job?.status === "running"} className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          {heading}
          <p className="mt-0.5 text-sm text-ink-soft">
            {LOOKING[p.kind][0].toUpperCase() + LOOKING[p.kind].slice(1)} near {p.town} from club sites, league pages and public social posts. Always confirm details with the club.
          </p>
        </div>
        {result && signedIn && (
          <button type="button" onClick={start} className="flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink"><RefreshCw size={14} /> Search again</button>
        )}
      </div>

      {!job && (
        <button type="button" onClick={start} className="btn">Search the web near {p.town}</button>
      )}

      {job?.status === "running" && (
        <div className="panel space-y-3 p-5" role="status">
          <p className="flex items-center gap-2 text-sm font-semibold"><span className="h-2 w-2 animate-pulse rounded-full bg-ink" /> Searching club sites and social posts near {p.town}…</p>
          <p className="text-xs text-ink-soft">Takes about 20–40 seconds. You can leave this page; the results will be here when you come back.</p>
          {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-field" />)}
        </div>
      )}

      {result?.error && <p className="notice-red">{result.error}</p>}
      {result?.note && <p className="notice">{result.note}</p>}

      {!!result?.finds?.length && (
        <ul className="panel overflow-hidden">
          {result.finds.map((f) => (
            <li key={f.key} className="row">
              <a href={f.url} target="_blank" rel="noopener noreferrer nofollow" className="flex gap-3 p-4 transition-colors duration-100 hover:bg-field/60 active:bg-field">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="chip-kit">{KIND[f.kind]}</span>
                    <span className="chip">{SOURCE[f.source]} · {f.domain}</span>
                  </div>
                  <p className="font-bold leading-snug">{f.title}</p>
                  {(f.club || f.age_group) && <p className="text-sm text-ink-soft">{[f.club, f.age_group].filter(Boolean).join(" · ")}</p>}
                  {(f.when || f.where) && (
                    <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      {f.when && <span className="flex items-center gap-1"><CalendarDays size={14} /> {f.when}</span>}
                      {f.where && <span className="flex items-center gap-1"><MapPin size={14} /> {f.where}</span>}
                    </p>
                  )}
                  {f.summary && <p className="text-sm">{f.summary}</p>}
                </div>
                <ArrowUpRight size={18} className="mt-1 shrink-0 text-ink-soft" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
