"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { joinTeam } from "@/app/actions";
import { JOIN_COOKIE } from "@/lib/teamInvite";

/** Remembers the invite while a family signs up and makes a player card, so they land back here. */
export function RememberInvite({ code }: { code: string }) {
  useEffect(() => {
    document.cookie = `${JOIN_COOKIE}=${code}; path=/; max-age=${60 * 60 * 24 * 3}; samesite=lax`;
  }, [code]);
  return null;
}

type Player = { id: string; name: string; sub: string; onTeam: boolean };

export default function JoinTeamForm({ code, teamName, players }: { code: string; teamName: string; players: Player[] }) {
  const router = useRouter();
  const open = players.filter((p) => !p.onTeam);
  const [picked, setPicked] = useState<string[]>(open.length === 1 ? [open[0].id] : []);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  function join() {
    setError(null);
    start(async () => {
      const res = await joinTeam(code, picked);
      if (res.error) setError(res.error);
      else router.push(`/teams/${res.teamId}?joined=1`);
    });
  }

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="label">{players.length > 1 ? "Who's joining?" : "Joining"}</legend>
        {players.map((p) => {
          const on = picked.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              disabled={p.onTeam || pending}
              onClick={() => toggle(p.id)}
              aria-pressed={on}
              className={`flex w-full items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition-colors active:scale-[0.99] ${
                p.onTeam ? "border-line bg-field text-ink-soft" : on ? "border-ink bg-ink text-white" : "border-line hover:border-ink"
              }`}
            >
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 ${on ? "border-white bg-white text-ink" : p.onTeam ? "border-line" : "border-line"}`}>
                {(on || p.onTeam) && <Check size={16} strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{p.name}</span>
                <span className={`block text-sm ${on ? "text-white/75" : "text-ink-soft"}`}>{p.onTeam ? "Already on this team" : p.sub}</span>
              </span>
            </button>
          );
        })}
      </fieldset>
      {error && <p className="notice" role="alert">{error}</p>}
      {open.length > 0 ? (
        <button type="button" className="btn w-full py-3 text-base" disabled={pending || picked.length === 0} onClick={join}>
          {pending ? "Joining…" : `Join ${teamName}`}
        </button>
      ) : (
        <p className="text-ink-soft">Everyone&apos;s already on this team.</p>
      )}
    </div>
  );
}
