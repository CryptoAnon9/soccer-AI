"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { leaveOrRemove } from "@/app/actions";

/** "Remove" for the coach, "Leave team" for the family. */
export default function RosterButton({ teamId, athleteId, name, leaving }: { teamId: string; athleteId: string; name: string; leaving: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  function go() {
    const q = leaving ? `Take ${name} off this team? You can rejoin with the coach's link.` : `Remove ${name} from the roster? Their family can rejoin only with the current invite link.`;
    if (!confirm(q)) return;
    start(async () => {
      const res = await leaveOrRemove(teamId, athleteId);
      if (res.error) alert(res.error);
      router.refresh();
    });
  }
  return (
    <button type="button" onClick={go} disabled={pending} className="text-sm font-semibold text-ink-soft hover:text-ink disabled:opacity-50">
      {pending ? "…" : leaving ? "Leave team" : "Remove"}
    </button>
  );
}
