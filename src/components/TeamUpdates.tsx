"use client";

import { useState, useTransition } from "react";
import { postTeamUpdate } from "@/app/actions";

/** Coach only: post an update to every family on the team. */
export function TeamUpdateComposer({ teamId, families }: { teamId: string; families: number }) {
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function post(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    start(async () => {
      const res = await postTeamUpdate(teamId, body);
      if (res.error) setMsg({ ok: false, text: res.error });
      else { setBody(""); setMsg({ ok: true, text: "Posted. Families were notified." }); }
    });
  }

  return (
    <form onSubmit={post} className="space-y-2">
      <label htmlFor="team-update" className="sr-only">Team update</label>
      <textarea id="team-update" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} rows={3} className="input"
        placeholder="Practice moved to 6pm Thursday, field 2" />
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" disabled={pending || !body.trim()}>{pending ? "Posting…" : "Post update"}</button>
        <span className="text-sm text-ink-soft">{families === 0 ? "No families on the team yet." : `Goes to ${families} ${families === 1 ? "family" : "families"}.`}</span>
        {msg && <span className={`text-sm font-semibold ${msg.ok ? "text-ink" : "text-red-700"}`} role="status">{msg.text}</span>}
      </div>
    </form>
  );
}
