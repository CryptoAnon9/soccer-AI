"use client";

import Link from "next/link";
import { useState } from "react";

type Match = { opening_id: string; team_id: string; team: string; age_group: string; score: number; reasons: string[]; watch_out?: string };

export default function MatchForm({ athletes }: { athletes: { id: string; name: string }[] }) {
  const [athleteId, setAthleteId] = useState(athletes[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ matches: Match[]; advice?: string | null; note?: string; error?: string } | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    const res = await fetch("/api/match", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ athleteId: athleteId || undefined, description }),
    });
    setResult(await res.json());
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={run} className="card space-y-3">
        {athletes.length > 0 && (
          <select className="input" value={athleteId} onChange={(e) => setAthleteId(e.target.value)}>
            {athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        )}
        <textarea
          className="input"
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. She played rec this year and is ready for travel. We're in Huntington, max 25 min drive, budget around $2k, can't do Mondays. Wants real playing time over the top team."
        />
        <button className="btn w-full" disabled={busy}>{busy ? "Finding matches…" : "Find my best fits"}</button>
      </form>

      {result?.error && <p className="card text-sm text-red-700">{result.error}</p>}
      {result?.note && <p className="card text-sm">{result.note}</p>}
      {result?.advice && <p className="card bg-green-50 text-sm">{result.advice}</p>}
      {result?.matches?.map((m) => (
        <Link key={m.opening_id} href={`/teams/${m.team_id}`} className="card block hover:border-pitch">
          <div className="flex items-center justify-between">
            <p className="font-bold">{m.team}</p>
            <span className="rounded-full bg-pitch px-2 py-0.5 text-xs font-bold text-white">{m.score}% fit</span>
          </div>
          <p className="text-sm text-neutral-500">{m.age_group}</p>
          <ul className="mt-2 list-disc pl-5 text-sm">{m.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
          {m.watch_out && <p className="mt-1 text-sm text-amber-800">⚠️ {m.watch_out}</p>}
        </Link>
      ))}
    </div>
  );
}
