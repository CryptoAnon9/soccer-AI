"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Link2, Search, Send, Share2, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import { useSheetDrag } from "@/components/useSheetDrag";
import { createClient } from "@/lib/supabase/client";
import type { ConversationRow } from "@/lib/messages";
import { trackClient } from "@/components/Analytics";

/**
 * Share sheet for a clip (Instagram-style): send it to people you already chat with, with an
 * optional note; or share it elsewhere / copy the link. Swipe down, tap outside or Escape to close.
 */
export default function SendClipSheet({ url, title, text, onClose }: { url: string; title: string; text?: string; onClose: () => void }) {
  const [supabase] = useState(() => createClient());
  const [chats, setChats] = useState<ConversationRow[] | null>(null);
  const [q, setQ] = useState("");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState<Record<string, "sending" | "sent" | "error">>({});
  const [copied, setCopied] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLButtonElement>(null);
  const close = useSheetDrag(true, onClose, sheet, list, backdrop);

  useEffect(() => {
    supabase.rpc("my_conversations").then(({ data }) => setChats(((data ?? []) as ConversationRow[]).filter((c) => c.status === "accepted")));
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = prev; };
  }, [supabase, close]);

  async function sendTo(c: ConversationRow) {
    if (sent[c.conversation_id]) return;
    setSent((s) => ({ ...s, [c.conversation_id]: "sending" }));
    const body = note.trim() ? `${note.trim()}\n${url}` : url;
    const { error } = await supabase.rpc("send_message", { conv: c.conversation_id, body, p_athlete: null, p_team: null });
    setSent((s) => ({ ...s, [c.conversation_id]: error ? "error" : "sent" }));
    if (!error) trackClient("clip_shared", { to: "chat" });
  }

  const shown = (chats ?? []).filter((c) => c.other_name.toLowerCase().includes(q.trim().toLowerCase()));

  return createPortal(
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Share clip">
      <button ref={backdrop} type="button" aria-label="Close" tabIndex={-1} onClick={close} className="sheet-fade absolute inset-0 cursor-default bg-black/55" />
      <div ref={sheet} className="sheet absolute inset-x-0 bottom-0 mx-auto flex max-h-[85dvh] max-w-lg flex-col rounded-t-3xl bg-paper pb-[env(safe-area-inset-bottom)] lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2 lg:rounded-3xl">
        <div aria-hidden className="flex h-5 shrink-0 items-center justify-center lg:hidden"><span className="h-1 w-10 rounded-full bg-line" /></div>
        <div className="flex items-center justify-between px-5 pb-2 pt-1">
          <h2 className="text-lg font-bold">Share</h2>
          <button type="button" onClick={close} className="icon-btn" aria-label="Close"><X size={20} /></button>
        </div>

        <div className="space-y-2 px-5 pb-3">
          <label className="flex items-center gap-2 rounded-2xl border border-transparent bg-field px-3 focus-within:border-ink">
            <Search size={16} className="text-ink-soft" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your chats" style={{ outline: "none" }} className="h-10 flex-1 bg-transparent text-[15px]" />
          </label>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Add a note (optional)" className="input" />
        </div>

        <div ref={list} className="min-h-24 flex-1 overflow-y-auto overscroll-contain px-2">
          {chats === null && [0, 1, 2].map((i) => <div key={i} className="mx-3 my-2 h-12 animate-pulse rounded-2xl bg-field" />)}
          {chats?.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-ink-soft">No chats yet. Message a coach or family first, then you can send clips here.</p>
          )}
          {shown.map((c) => {
            const st = sent[c.conversation_id];
            return (
              <div key={c.conversation_id} className="flex items-center gap-3 rounded-2xl px-3 py-2">
                <Avatar name={c.other_name} dark={c.other_role === "coach"} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{c.other_name}</p>
                  <p className="truncate text-xs text-ink-soft">{c.other_role === "coach" ? (c.other_school ? `Coach · ${c.other_school}` : "Coach") : c.other_role === "player" ? "Player" : "Parent"}{c.kind === "recruiting" && c.third_name ? ` · ${c.third_name} included` : ""}</p>
                </div>
                <button
                  type="button"
                  onClick={() => sendTo(c)}
                  disabled={st === "sending" || st === "sent"}
                  className={st === "sent" ? "btn-ghost px-4 py-2" : "btn px-4 py-2"}
                >
                  {st === "sent" ? <><Check size={16} /> Sent</> : st === "sending" ? "Sending…" : st === "error" ? "Try again" : <><Send size={15} /> Send</>}
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex gap-2 border-t border-line px-5 py-3">
          {typeof navigator !== "undefined" && "share" in navigator && (
            <button type="button" className="btn-ghost flex-1" onClick={() => navigator.share({ title, text, url }).catch(() => {})}><Share2 size={17} /> Share elsewhere</button>
          )}
          <button type="button" className="btn-ghost flex-1" onClick={() => navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => {})}>
            {copied ? <><Check size={17} /> Copied</> : <><Link2 size={17} /> Copy link</>}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
