"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { startConversation } from "@/app/actions";

export default function NewMessageForm({ to, athlete, team, name, placeholder }: {
  to: string; athlete: string | null; team: string | null; name: string; placeholder: string;
}) {
  const [state, action, pending] = useActionState(startConversation, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="to" value={to} />
      {athlete && <input type="hidden" name="athlete" value={athlete} />}
      {team && <input type="hidden" name="team" value={team} />}
      <label className="block">
        <span className="label">Message</span>
        <textarea name="body" required maxLength={2000} rows={5} autoFocus placeholder={placeholder} aria-label={`Message ${name}`} className="input" />
      </label>
      {state?.error && <p role="alert" className="text-sm font-semibold text-red">{state.error}</p>}
      <button className="btn w-full" disabled={pending}><Send size={17} /> {pending ? "Sending…" : `Send to ${name}`}</button>
    </form>
  );
}
