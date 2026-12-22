"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Check, Share2 } from "lucide-react";
import { shareUrl } from "@/lib/share";
import { trackClient } from "@/components/Analytics";

// Loaded only when someone opens it.
const SendClipSheet = dynamic(() => import("@/components/SendClipSheet"), { ssr: false });

/**
 * Signed in: opens a share sheet to send it to your chats (or share elsewhere / copy).
 * Signed out: native share sheet where available (phones), otherwise copies the link.
 */
export default function ShareButton({ path, title, text, variant = "icon", signedIn = false }: { path: string; title: string; text?: string; variant?: "icon" | "button" | "rail"; signedIn?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [sheet, setSheet] = useState(false);
  async function share() {
    const url = shareUrl(path);
    if (signedIn) return setSheet(true);
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        trackClient("clip_shared", { to: "outside" });
        return;
      } catch {
        // cancelled or unsupported: fall back to copy
      }
    }
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  const sheetEl = sheet ? <SendClipSheet url={shareUrl(path)} title={title} text={text} onClose={() => setSheet(false)} /> : null;
  if (variant === "button") {
    return (
      <>{sheetEl}<button type="button" onClick={share} className="btn-ghost">
        {copied ? <Check size={18} /> : <Share2 size={18} />} {copied ? "Link copied" : "Share"}
      </button></>
    );
  }
  if (variant === "rail") {
    return (
      <>{sheetEl}<button type="button" onClick={share} aria-label={copied ? "Link copied" : "Share"} className="group flex flex-col items-center gap-1 text-xs font-bold text-white">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-white/10 transition-colors group-hover:bg-white/20 [@media(max-height:760px)]:h-10 [@media(max-height:760px)]:w-10">
          {copied ? <Check size={22} /> : <Share2 size={22} />}
        </span>
        {copied ? "Copied" : "Share"}
      </button></>
    );
  }
  return (
    <>{sheetEl}<button type="button" onClick={share} aria-label={copied ? "Link copied" : "Share"} className="flex items-center gap-1.5 rounded-full px-2.5 py-2 text-sm font-semibold hover:bg-paper">
      {copied ? <Check size={22} className="text-kit" /> : <Share2 size={22} />}
      {copied && <span className="text-kit">Link copied</span>}
    </button></>
  );
}
