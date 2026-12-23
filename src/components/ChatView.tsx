"use client";

import { useDraft } from "@/lib/useDraft";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BadgeCheck, Ban, Flag, MoreHorizontal, Send, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { blockUser, reportMessage, respondToRequest } from "@/app/actions";
import { ageGroup } from "@/lib/constants";
import type { ChatPerson, ContextCards, ConversationRow, Message } from "@/lib/messages";
import Avatar from "@/components/Avatar";
import ClipShareCard from "@/components/ClipShareCard";
import { clipLink } from "@/lib/clipLinks";
import { trackClient } from "@/components/Analytics";

type Local = Message & { pending?: boolean; failed?: boolean };

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date(new Date().toDateString()).getTime();
  const that = new Date(d.toDateString()).getTime();
  if (that === today) return "Today";
  if (today - that === 86400000) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
};
const clipCache = new Map<string, ReturnType<typeof clipLink>>();
/** The clip linked in a message, if any (cached per message body). */
const clipOf = (m: { body: string }) => {
  if (!clipCache.has(m.body)) clipCache.set(m.body, clipLink(m.body));
  return clipCache.get(m.body)!;
};
const newDayOf = (a: { created_at: string }, b: { created_at: string }) => new Date(a.created_at).toDateString() !== new Date(b.created_at).toDateString();
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

const ROLE: Record<string, string> = { coach: "Coach", parent: "Parent", player: "Player" };

export default function ChatView({ conv, me, initial, cards, pending, people = [], otherPage = null }: {
  conv: ConversationRow;
  /** Their player card or team, so tapping the name in the header goes somewhere. */
  otherPage?: string | null;
  /** Everyone in the chat; recruiting chats have three (coach, player, parent). */
  people?: ChatPerson[];
  me: string;
  initial: Message[];
  cards: ContextCards;
  /** "About" card to attach to the next message (from a Message button on a player or team page). */
  pending: { athlete: string | null; team: string | null };
}) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [messages, setMessages] = useState<Local[]>(initial);
  const [draft, setDraft] = useDraft(`msg:${conv.conversation_id}`);
  const [error, setError] = useState<string | null>(null);
  const [about, setAbout] = useState(pending);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // The options menu closes on a touch anywhere outside it, or Escape.
  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [menu]);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, start] = useTransition();
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const isRequest = conv.status !== "accepted";
  const group = conv.kind === "recruiting";
  const nameOf = (id: string) => people.find((p) => p.user_id === id)?.display_name ?? "";
  const meRole = people.find((p) => p.user_id === me)?.role;
  const otherLabel = [ROLE[conv.other_role] ?? "", conv.other_school].filter(Boolean).join(" · ");

  const toBottom = (smooth = true) =>
    requestAnimationFrame(() => list.current?.scrollTo({ top: list.current.scrollHeight, behavior: smooth ? "smooth" : "auto" }));

  // Open at the newest message, mark the chat read, and listen for new messages live.
  useEffect(() => {
    toBottom(false);
    if (!isRequest) supabase.rpc("mark_conversation_read", { conv: conv.conversation_id }).then(() => router.refresh());
    const ch = supabase
      .channel(`chat:${conv.conversation_id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conv.conversation_id}` },
        (payload) => {
          const m = payload.new as Message;
          setMessages((ms) => (ms.some((x) => x.id === m.id) ? ms : [...ms, m]));
          toBottom();
          if (m.sender_id !== me && !isRequest) supabase.rpc("mark_conversation_read", { conv: conv.conversation_id });
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [conv.conversation_id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(text: string, retryOf?: number) {
    const body = text.trim();
    if (!body) return;
    setError(null);
    const temp = retryOf ?? -Date.now();
    const optimistic: Local = {
      id: temp, conversation_id: conv.conversation_id, sender_id: me, body,
      athlete_id: about.athlete, team_id: about.team, created_at: new Date().toISOString(), pending: true,
    };
    setMessages((ms) => (retryOf ? ms.map((m) => (m.id === retryOf ? optimistic : m)) : [...ms, optimistic]));
    if (!retryOf) setDraft("");
    toBottom();
    const { data, error: err } = await supabase.rpc("send_message", {
      conv: conv.conversation_id, body, p_athlete: about.athlete, p_team: about.team,
    });
    if (err) {
      setError(err.message);
      setMessages((ms) => ms.map((m) => (m.id === temp ? { ...m, pending: false, failed: true } : m)));
      return;
    }
    trackClient("message_sent", { with_card: !!(about.athlete || about.team) });
    setAbout({ athlete: null, team: null });
    // Swap the temporary bubble for the real one (unless the live update already added it).
    setMessages((ms) => {
      const real = { ...optimistic, id: Number(data), pending: false };
      return ms.some((m) => m.id === real.id) ? ms.filter((m) => m.id !== temp) : ms.map((m) => (m.id === temp ? real : m));
    });
    if (conv.status !== "accepted") router.refresh();
  }

  function report(m: Message) {
    const reason = prompt("What's wrong with this message? Our team reviews every report within 24 hours.");
    if (reason === null) return;
    start(async () => {
      const res = await reportMessage(m.id, reason);
      alert(res.error ? `Couldn't send the report: ${res.error}` : "Reported. Thanks for helping keep Wazza safe.");
      setPicked(null);
    });
  }
  function block() {
    setMenu(false);
    if (!confirm(`Block ${conv.other_name}? Neither of you will be able to message the other, and this chat will be hidden.`)) return;
    start(async () => {
      await blockUser(conv.other_id);
      router.push("/messages");
    });
  }

  const aboutCard = (athleteId: string | null, teamId: string | null, mine: boolean) => {
    const a = athleteId ? cards.athletes[athleteId] : null;
    const t = teamId ? cards.teams[teamId] : null;
    if (!a && !t) return null;
    return (
      <Link
        href={a ? `/athletes/${a.id}` : `/teams/${t!.id}`}
        className={`mb-1.5 block rounded-xl px-3 py-2 text-[13px] ${mine ? "bg-white/15 text-white" : "bg-paper text-ink"} hover:underline`}
      >
        <span className="opacity-70">About </span>
        <span className="font-bold">{a ? `${a.first_name} ${a.last_initial}.` : `${t!.club_name} ${t!.team_name}`}</span>
        {a && <span className="opacity-70"> · {ageGroup(a.birth_year)}{a.positions.length ? ` · ${a.positions.slice(0, 2).join("/")}` : ""}</span>}
      </Link>
    );
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col overflow-hidden bg-paper max-md:fixed max-md:inset-x-0 max-md:bottom-[var(--m-tab)] max-md:top-[var(--m-head)] max-md:z-10 md:h-[calc(100dvh-4rem)] md:rounded-3xl md:border md:border-line">
      {/* header */}
      <header className="flex shrink-0 items-center gap-3 border-b border-line px-3 py-2.5 sm:px-4">
        <Link href={isRequest ? "/messages?tab=requests" : "/messages"} className="icon-btn" aria-label="Back to messages"><ArrowLeft size={20} /></Link>
        <Avatar name={conv.other_name} size={38} dark={conv.other_role === "coach"} />
        <div className="min-w-0 flex-1 leading-tight">
          {otherPage
            ? <Link href={otherPage} className="block truncate font-bold underline-offset-2 hover:underline">{conv.other_name}</Link>
            : <p className="truncate font-bold">{conv.other_name}</p>}
          <p className="flex items-center gap-1 truncate text-xs text-ink-soft">
            {otherLabel}
            {conv.other_role === "coach" && conv.other_verified && <><BadgeCheck size={13} className="shrink-0 text-ink" /> Verified</>}
          </p>
          {group && conv.third_name && <p className="truncate text-xs font-semibold text-ink-soft">{meRole === "parent" ? `About ${conv.third_name}` : `${conv.third_name} (parent) included`}</p>}
        </div>
        <div ref={menuRef} className="relative">
          <button className="icon-btn" aria-label="Chat options" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><MoreHorizontal size={20} /></button>
          {menu && (
            <div className="absolute right-0 top-11 z-20 w-56 overflow-hidden rounded-2xl border border-line bg-paper py-1 shadow-lg">
              <p className="px-4 py-2 text-xs text-ink-soft">To report one message, tap it.</p>
              <button onClick={block} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-semibold text-red hover:bg-field"><Ban size={16} /> Block {conv.other_name}</button>
            </div>
          )}
        </div>
      </header>

      {/* messages */}
      <div ref={list} className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5" onClick={() => setMenu(false)}>
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <Avatar name={conv.other_name} size={64} dark={conv.other_role === "coach"} />
          <p className="font-bold">{conv.other_name}</p>
          {group ? (
            <p className="max-w-xs text-xs text-ink-soft">
              Recruiting chat. {people.length ? people.map((p) => p.user_id === me ? "you" : p.display_name).join(", ") : "A parent is included"}: everyone here sees every message. Keep it about soccer and school, and report anything that feels off.
            </p>
          ) : (
            <p className="max-w-xs text-xs text-ink-soft">Keep it about the game. Never share a player&apos;s address or school, and report anything that feels off.</p>
          )}
        </div>
        {messages.map((m, i) => {
          const mine = m.sender_id === me;
          const prev = messages[i - 1];
          const next = messages[i + 1];
          const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
          const firstOfGroup = !prev || prev.sender_id !== m.sender_id || newDayOf(prev, m);
          const lastOfGroup = !next || next.sender_id !== m.sender_id || new Date(next.created_at).getTime() - new Date(m.created_at).getTime() > 5 * 60000;
          return (
            <div key={m.id}>
              {newDay && <p className="my-4 text-center text-xs font-semibold text-ink-soft">{dayLabel(m.created_at)}</p>}
              <div className={`flex ${mine ? "justify-end" : "justify-start"} ${lastOfGroup ? "mb-3" : "mb-1"}`}>
                <div className={`max-w-[80%] ${mine ? "items-end" : "items-start"} flex flex-col`}>
                  {group && !mine && firstOfGroup && nameOf(m.sender_id) && (
                    <span className="mb-1 px-3 text-xs font-semibold text-ink-soft">{nameOf(m.sender_id)}</span>
                  )}
                  {/* A shared clip shows as a card; any note sent with it shows as a bubble below. */}
                  {clipOf(m) && (
                    <div className={`flex items-end gap-1.5 ${mine ? "flex-row-reverse" : ""} ${clipOf(m)!.rest ? "mb-1" : ""}`}>
                      <ClipShareCard id={clipOf(m)!.id} mine={mine} />
                      {!mine && !clipOf(m)!.rest && (
                        <button type="button" onClick={() => setPicked(picked === m.id ? null : m.id)} aria-label="Message options" className="icon-btn h-8 w-8"><MoreHorizontal size={16} /></button>
                      )}
                    </div>
                  )}
                  {(!clipOf(m) || clipOf(m)!.rest || m.athlete_id || m.team_id) && (
                  <button
                    type="button"
                    onClick={() => !mine && setPicked(picked === m.id ? null : m.id)}
                    className={`whitespace-pre-wrap break-words rounded-3xl px-4 py-2.5 text-left text-[15px] leading-snug ${
                      mine ? "rounded-br-lg bg-ink text-white" : "rounded-bl-lg bg-field text-ink"
                    } ${m.pending ? "opacity-60" : ""} ${mine ? "cursor-default" : ""}`}
                  >
                    {aboutCard(m.athlete_id, m.team_id, mine)}
                    {clipOf(m) ? clipOf(m)!.rest : m.body}
                  </button>
                  )}
                  {m.failed ? (
                    <button type="button" onClick={() => send(m.body, m.id)} className="mt-1 text-xs font-semibold text-red">Not sent. Tap to try again</button>
                  ) : lastOfGroup ? (
                    <span className="mt-1 px-1 text-[11px] text-ink-soft">{m.pending ? "Sending…" : clock(m.created_at)}</span>
                  ) : null}
                  {picked === m.id && !mine && (
                    <button type="button" disabled={busy} onClick={() => report(m)} className="mt-1 inline-flex items-center gap-1 px-1 text-xs font-semibold text-red">
                      <Flag size={12} /> Report this message
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* request banner or composer */}
      {isRequest ? (
        <div className="shrink-0 border-t border-line p-4 text-center">
          <p className="font-bold">{conv.other_name} wants to message you</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink-soft">
            {group && conv.third_name ? `${meRole === "parent" ? `This is about ${conv.third_name}, and you're included.` : `${conv.third_name} is included.`} ` : ""}
            They won&apos;t know you&apos;ve seen this unless you accept or reply. Declining hides it quietly.
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <form action={respondToRequest.bind(null, conv.conversation_id, false)}><button className="btn-ghost px-6">Decline</button></form>
            <form action={respondToRequest.bind(null, conv.conversation_id, true)}><button className="btn px-6">Accept</button></form>
          </div>
        </div>
      ) : (
        <div className="shrink-0 border-t border-line bg-paper px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 sm:px-4">
          {error && <p role="alert" className="mb-2 px-1 text-sm font-semibold text-red">{error}</p>}
          {(about.athlete || about.team) && (
            <div className="mb-2 flex items-center gap-2 rounded-xl bg-field px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">
                <span className="text-ink-soft">About </span>
                <span className="font-semibold">
                  {about.athlete && cards.athletes[about.athlete]
                    ? `${cards.athletes[about.athlete].first_name} ${cards.athletes[about.athlete].last_initial}.`
                    : about.team && cards.teams[about.team]
                      ? `${cards.teams[about.team].club_name} ${cards.teams[about.team].team_name}`
                      : "this player"}
                </span>
              </span>
              <button type="button" className="icon-btn h-7 w-7" aria-label="Remove" onClick={() => setAbout({ athlete: null, team: null })}><X size={14} /></button>
            </div>
          )}
          <form
            onSubmit={(e) => { e.preventDefault(); send(draft); input.current?.focus(); }}
            className="flex items-end gap-2"
          >
            <textarea
              ref={input}
              value={draft}
              onChange={(e) => { setDraft(e.target.value); setError(null); }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                  e.preventDefault();
                  send(draft);
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder="Message"
              aria-label={`Message ${conv.other_name}`}
              className="max-h-36 min-h-11 flex-1 resize-none rounded-3xl border border-transparent bg-field px-4 py-2.5 text-[15px] leading-snug [field-sizing:content] placeholder:text-ink-soft/80 focus:border-ink focus:bg-paper focus:outline-none"
            />
            <button
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-white transition-colors hover:bg-kit-deep disabled:bg-line disabled:text-ink-soft"
              disabled={!draft.trim()}
              aria-label="Send"
            >
              <Send size={18} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
