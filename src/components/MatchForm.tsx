"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getJob, resumeJob, runJob, useJob } from "@/lib/bgJobs";
import { AlertTriangle, ArrowUpRight, Check, Globe, Megaphone } from "lucide-react";
import type { MatchResult } from "@/app/api/match/route";

const EXAMPLE =
  "She played rec this year and is ready for travel. We can drive about 25 minutes. Budget around $2,000. Mondays don't work. She'd rather get real playing time than sit on the top team.";

type Result = { matches?: MatchResult[]; advice?: string | null; note?: string; error?: string; town?: string };
type Req = { athleteId?: string | null; description?: string; town?: string };
const JOB = "match";
// What you've typed, kept while you visit other tabs (like an unsent caption on Instagram).
const draft: Req = {};

export default function MatchForm({ athletes, defaultTown }: { athletes: { id: string; name: string; town: string | null }[]; defaultTown: string }) {
  // The search runs in the background: switch tabs mid-search and it keeps going; come back to it
  // (or reopen the app later) and you see it still working, or the results, with your words filled in.
  const job = useJob<Result>(JOB);
  const startReq = getJob<Result>(JOB)?.request as Req | undefined;
  const [athleteId, setAthleteIdRaw] = useState(draft.athleteId ?? startReq?.athleteId ?? athletes[0]?.id ?? "");
  const [town, setTownRaw] = useState(draft.town ?? (startReq?.town || athletes[0]?.town || defaultTown));
  const [description, setDescriptionRaw] = useState(draft.description ?? startReq?.description ?? "");
  const setAthleteId = (v: string) => { draft.athleteId = v; setAthleteIdRaw(v); };
  const setTown = (v: string | ((t: string) => string)) => setTownRaw((t) => (draft.town = typeof v === "function" ? v(t) : v));
  const setDescription = (v: string | ((d: string) => string)) => setDescriptionRaw((d) => (draft.description = typeof v === "function" ? v(d) : v));
  const [requested, setRequested] = useState<Record<string, "sending" | "done">>({});
  const busy = job?.status === "running";
  const result = job && job.status !== "running" ? job.result ?? null : null;

  // After a refresh or reopening the app: pick up your last search from the server.
  useEffect(() => {
    resumeJob<Result>(JOB, "/api/match").then((found) => {
      const r = getJob<Result>(JOB)?.request as Req | undefined;
      if (found === "found" && r) {
        if (r.description) setDescription((d) => d || r.description!);
        if (r.town) setTown((t) => (t === (athletes[0]?.town || defaultTown) ? r.town! : t));
        if (r.athleteId && athletes.some((a) => a.id === r.athleteId)) setAthleteId(r.athleteId);
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function run(e: React.FormEvent) {
    e.preventDefault();
    const req = { athleteId: athleteId || null, description, town };
    runJob<Result>(
      JOB,
      req,
      () =>
        fetch("/api/match", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...req, athleteId: athleteId || undefined }),
        }).then((res) => res.json().catch(() => ({ error: "Something went wrong. Try again." }))),
      (r) => !!r.error,
    );
  }

  async function requestClub(m: MatchResult) {
    setRequested((r) => ({ ...r, [m.key]: "sending" }));
    await fetch("/api/club-requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ club: m.club, url: m.url, town: result?.town }),
    }).catch(() => null);
    setRequested((r) => ({ ...r, [m.key]: "done" }));
  }

  const webCount = result?.matches?.filter((m) => m.source === "web").length ?? 0;

  return (
    <div className="space-y-8">
      <form onSubmit={run} className="panel space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {athletes.length > 0 && (
            <label className="block"><span className="label">Player</span>
              <select className="input" value={athleteId} onChange={(e) => {
                setAthleteId(e.target.value);
                const t = athletes.find((a) => a.id === e.target.value)?.town;
                if (t) setTown(t);
              }}>
                {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
          )}
          <label className="block"><span className="label">Search near</span>
            <input className="input" value={town} onChange={(e) => setTown(e.target.value)} placeholder="Huntington, NY" required />
          </label>
        </div>
        <label className="block">
          <span className="label">What are you looking for?</span>
          <textarea className="input" rows={5} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={EXAMPLE} />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn px-6" disabled={busy || !town.trim()}>{busy ? "Searching clubs near you…" : "Find the best fits"}</button>
          <span className="text-xs text-ink-soft">{busy ? "This takes about 20–40 seconds. You can leave this tab; it keeps searching." : "Suggestions can be wrong. Always confirm with the club."}</span>
        </div>
      </form>

      {result?.error && <p className="notice-red">{result.error}</p>}
      {result?.note && <p className="notice">{result.note}</p>}

      {result?.matches && result.matches.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="display-md">Best fits near {result.town}</h2>
            {webCount > 0 && <p className="mt-1 text-sm text-ink-soft">Includes {webCount} {webCount === 1 ? "club" : "clubs"} found on the web that {webCount === 1 ? "isn't" : "aren't"} on Pitchside yet. Check details on their site.</p>}
          </div>
          {result.advice && <p className="text-[15px]">{result.advice}</p>}
          <ol className="panel overflow-hidden">
            {result.matches.map((m) => {
              const inner = (
                <>
                  <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-kit py-2 text-white">
                    <span className="num text-3xl leading-none">{m.score}</span>
                    <span className="text-[11px] font-semibold text-white/80">fit score</span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold leading-snug">{m.club}{m.team ? ` ${m.team}` : ""}</p>
                      {m.source === "web" ? (
                        <span className="chip"><Globe size={12} /> {m.domain}</span>
                      ) : (
                        <span className="chip-kit">On Pitchside</span>
                      )}
                    </div>
                    {m.age_group && <p className="text-sm text-ink-soft">{m.age_group}</p>}
                    <ul className="space-y-1">
                      {m.reasons.map((r, i) => <li key={i} className="flex gap-2 text-sm"><Check size={16} className="mt-0.5 shrink-0 text-kit" /> {r}</li>)}
                    </ul>
                    {m.next_step && <p className="text-sm font-semibold">{m.next_step}</p>}
                    {m.watch_out && <p className="flex gap-2 rounded-lg bg-yellow-wash px-2.5 py-1.5 text-sm"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {m.watch_out}</p>}
                    {m.source === "web" && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
                        <a href={m.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm font-semibold text-kit hover:underline">Visit club site <ArrowUpRight size={15} /></a>
                        {requested[m.key] === "done" ? (
                          <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-soft"><Check size={15} /> We&apos;ll invite them to Pitchside</span>
                        ) : (
                          <button type="button" onClick={() => requestClub(m)} disabled={requested[m.key] === "sending"} className="flex items-center gap-1.5 text-sm font-semibold text-ink hover:text-kit">
                            <Megaphone size={15} /> Bring this club to Pitchside
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </>
              );
              return (
                <li key={m.key} className="row">
                  {m.source === "web" ? (
                    <div className="flex gap-4 p-4 sm:p-5">{inner}</div>
                  ) : (
                    <Link href={`/teams/${m.team_id}`} className="flex gap-4 p-4 transition-colors hover:bg-field/60 sm:p-5">{inner}</Link>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
