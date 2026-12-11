"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, Check } from "lucide-react";

type Match = { opening_id: string; team_id: string; team: string; age_group: string; score: number; reasons: string[]; watch_out?: string };

const EXAMPLE =
  "She played rec this year and is ready for travel. We're in Huntington and can drive about 25 minutes. Budget around $2,000. Mondays don't work. She'd rather get real playing time than sit on the top team.";

export default function MatchForm({ athletes }: { athletes: { id: string; name: string }[] }) {
  const [athleteId, setAthleteId] = useState(athletes[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ matches?: Match[]; advice?: string | null; note?: string; error?: string } | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    const res = await fetch("/api/match", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ athleteId: athleteId || undefined, description }),
    });
    setResult(await res.json().catch(() => ({ error: "Something went wrong. Try again." })));
    setBusy(false);
  }

  return (
    <div className="space-y-8">
      <form onSubmit={run} className="panel space-y-4 p-5">
        {athletes.length > 1 && (
          <label className="block"><span className="label">Player</span>
            <select className="input" value={athleteId} onChange={(e) => setAthleteId(e.target.value)}>
              {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
        )}
        <label className="block">
          <span className="label">What are you looking for?</span>
          <textarea className="input" rows={5} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={EXAMPLE} />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn px-6" disabled={busy}>{busy ? "Ranking teams…" : "Find the best fits"}</button>
          <span className="text-xs text-ink-soft">Suggestions can be wrong. Always talk to the coach.</span>
        </div>
      </form>

      {result?.error && <p className="notice-red">{result.error}</p>}
      {result?.note && <p className="notice">{result.note}</p>}

      {result?.matches && result.matches.length > 0 && (
        <section className="space-y-4">
          <h2 className="display-md">Best fits</h2>
          {result.advice && <p className="text-[15px]">{result.advice}</p>}
          <ol className="panel overflow-hidden">
            {result.matches.map((m) => (
              <li key={m.opening_id} className="row">
                <Link href={`/teams/${m.team_id}`} className="flex gap-4 p-4 transition-colors hover:bg-field/60 sm:p-5">
                  <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-kit py-2 text-white">
                    <span className="num text-3xl leading-none">{m.score}</span>
                    <span className="text-[11px] font-semibold text-white/80">fit score</span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="font-bold leading-snug">{m.team}</p>
                    <p className="text-sm text-ink-soft">{m.age_group}</p>
                    <ul className="space-y-1">
                      {m.reasons.map((r, i) => <li key={i} className="flex gap-2 text-sm"><Check size={16} className="mt-0.5 shrink-0 text-kit" /> {r}</li>)}
                    </ul>
                    {m.watch_out && <p className="flex gap-2 rounded-lg bg-yellow-wash px-2.5 py-1.5 text-sm"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {m.watch_out}</p>}
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
