"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, RefreshCw, Share2 } from "lucide-react";
import { resetTeamInvite } from "@/app/actions";
import { trackClient } from "@/components/Analytics";

/** Coach only: the team's invite link and QR code. */
export default function TeamInvite({ teamId, teamName, url, qrSvg }: { teamId: string; teamName: string; url: string; qrSvg: string }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      trackClient("invite_link_shared", { how: "copy" });
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Couldn't copy. Press and hold the link to copy it.");
    }
  }

  async function share() {
    const text = `Join ${teamName} on Wazza: ${url}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Join ${teamName}`, text: `Join ${teamName} on Wazza`, url });
        trackClient("invite_link_shared", { how: "share" });
      } catch { /* closed the share sheet */ }
    } else {
      await navigator.clipboard.writeText(text).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  function reset() {
    if (!confirm("Make a new link? The old link and QR code stop working. Families already on the team stay on it.")) return;
    setError(null);
    start(async () => {
      const res = await resetTeamInvite(teamId);
      if (res.error) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <section className="panel overflow-hidden" aria-labelledby="invite-h">
      <div className="grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-6">
        <div className="min-w-0 space-y-3">
          <h2 id="invite-h" className="display-sm">Invite families</h2>
          <p className="text-[15px] text-ink-soft">
            Send this link in your team group chat, or show the QR code at practice. Families tap it, add their player, and they&apos;re on your roster.
          </p>
          <p className="truncate rounded-xl border border-line bg-field px-3 py-2.5 font-mono text-sm" title={url}>{url}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={share} className="btn"><Share2 size={17} /> Share link</button>
            <button type="button" onClick={copy} className="btn-ghost">{copied ? <><Check size={17} /> Copied</> : <><Copy size={17} /> Copy</>}</button>
            <a href={`/api/teams/${teamId}/qr`} onClick={() => trackClient("invite_link_shared", { how: "qr_download" })} className="btn-ghost"><Download size={17} /> QR code</a>
          </div>
        </div>
        <div className="mx-auto w-44 shrink-0 rounded-2xl border border-line bg-white p-2.5 sm:w-40 [&_svg]:h-auto [&_svg]:w-full" aria-label="QR code for the invite link" role="img" dangerouslySetInnerHTML={{ __html: qrSvg }} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-5 py-3 text-sm sm:px-6">
        <span className="text-ink-soft">Link passed around too far?</span>
        <button type="button" onClick={reset} disabled={pending} className="inline-flex items-center gap-1.5 font-semibold text-kit disabled:opacity-50">
          <RefreshCw size={14} className={pending ? "animate-spin" : ""} /> Make a new link
        </button>
        {error && <span className="w-full text-sm font-semibold text-red-700" role="alert">{error}</span>}
      </div>
    </section>
  );
}
