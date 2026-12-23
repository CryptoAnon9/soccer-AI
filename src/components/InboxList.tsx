import Link from "next/link";
import { BadgeCheck, MessageCircle } from "lucide-react";
import { shortTime, type ConversationRow } from "@/lib/messages";
import Avatar from "@/components/Avatar";
import { clipLink } from "@/lib/clipLinks";

/** Inbox preview: a shared clip reads "Sent a clip" (plus any note) instead of a long link. */
const previewText = (b: string | null) => {
  if (!b) return "";
  const c = clipLink(b);
  return c ? (c.rest ? `Sent a clip: ${c.rest}` : "Sent a clip") : b;
};

/** The list of chats (or requests) in the inbox. */
export default function InboxList({ rows: shown, me, tab, isCoach, role }: { rows: ConversationRow[]; me: string; tab: "messages" | "requests"; isCoach: boolean; role?: string }) {
  const profile = { role: role ?? (isCoach ? "coach" : "parent") };
  const user = { id: me };
  return (
    <>
      {shown.length === 0 ? (
        <div className="py-16 text-center">
          <MessageCircle size={36} className="mx-auto text-line" />
          <p className="mt-3 font-bold">{tab === "requests" ? "No message requests" : "No messages yet"}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink-soft">
            {tab === "requests"
              ? "When someone new messages you, it shows up here first."
              : profile?.role === "coach"
                ? "Message a family from a player's profile or from someone who sent interest in your team."
                : profile?.role === "player"
                  ? "Message a college coach from their program's team page. Your parent is included."
                  : "Message a coach from any team page."}
          </p>
          {tab === "messages" && profile?.role === "parent" && <Link href="/teams" className="btn mt-5">Find a team</Link>}
        </div>
      ) : (
        <ul className="mt-2 divide-y divide-line/70">
          {shown.map((c) => (
            <li key={c.conversation_id}>
              <Link href={`/messages/${c.conversation_id}`} className="-mx-3 flex items-center gap-3.5 rounded-2xl px-3 py-3.5 transition-colors duration-100 hover:bg-field active:bg-field">
                <Avatar name={c.other_name} dark={c.other_role === "coach"} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5">
                    <span className={`truncate ${c.unread || c.status === "request" ? "font-bold" : "font-semibold"}`}>{c.other_name}</span>
                    {c.other_role === "coach" && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-ink-soft">
                        {c.other_school ? `Coach · ${c.other_school}` : "Coach"}{c.other_verified && <BadgeCheck size={14} className="text-ink" aria-label="Verified coach" />}
                      </span>
                    )}
                  </p>
                  {c.kind === "recruiting" && c.third_name && (
                    <p className="truncate text-xs text-ink-soft">{c.other_role === "coach" && profile.role === "parent" ? `About ${c.third_name}` : `${c.third_name} included`}</p>
                  )}
                  <p className={`truncate text-sm ${c.unread ? "font-semibold text-ink" : "text-ink-soft"}`}>
                    {c.last_sender === user.id ? "You: " : ""}{previewText(c.last_body)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="text-xs text-ink-soft">{shortTime(c.last_at)}</span>
                  {c.unread && <span className="h-2.5 w-2.5 rounded-full bg-brand" aria-label="Unread" />}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
