import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, BadgeCheck, ShieldCheck } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { loadCards, messagingMissing, type ConversationRow } from "@/lib/messages";
import { ageGroup } from "@/lib/constants";
import Avatar from "@/components/Avatar";
import NewMessageForm from "@/components/NewMessageForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "New message" };

export default async function NewMessagePage({ searchParams }: { searchParams: Promise<{ to?: string; athlete?: string; team?: string }> }) {
  const { to, athlete = null, team = null } = await searchParams;
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!to) redirect("/messages");

  // Already talking? Go straight to that chat, carrying the "About" card along.
  const { data: rows, error } = await supabase.rpc("my_conversations", { include_declined: true });
  if (messagingMissing(error)) redirect("/messages");
  const existing = ((rows ?? []) as ConversationRow[]).find((r) => r.other_id === to);
  if (existing) {
    const q = new URLSearchParams({ ...(athlete ? { athlete } : {}), ...(team ? { team } : {}) }).toString();
    redirect(`/messages/${existing.conversation_id}${q ? `?${q}` : ""}`);
  }

  const [{ data: reason }, { data: them }, cards] = await Promise.all([
    supabase.rpc("message_block_reason", { other: to }),
    supabase.from("profiles").select("display_name, role, coach_verified").eq("id", to).maybeSingle(),
    loadCards(supabase, [], { athlete, team }),
  ]);
  const name = them?.display_name ?? "this person";
  const a = athlete ? cards.athletes[athlete] : null;
  const t = team ? cards.teams[team] : null;
  const iAmCoach = profile?.role === "coach";
  const recruiting = profile?.role === "player" || them?.role === "player";

  return (
    <div className="mx-auto max-w-xl">
      <Link href="/messages" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink"><ArrowLeft size={16} /> Messages</Link>
      <h1 className="display-lg mt-3">New message</h1>

      <div className="panel mt-5 flex items-center gap-3.5 p-4">
        <Avatar name={name} dark={them?.role === "coach"} />
        <div className="min-w-0">
          <p className="truncate font-bold">{name}</p>
          <p className="flex items-center gap-1 text-sm text-ink-soft">
            {them?.role === "coach" ? "Coach" : them?.role === "player" ? "Player" : "Parent"}
            {them?.role === "coach" && them.coach_verified && <><BadgeCheck size={14} className="text-ink" /> Verified</>}
          </p>
        </div>
      </div>

      {(a || t) && (
        <p className="mt-3 rounded-xl bg-field px-4 py-2.5 text-sm">
          <span className="text-ink-soft">About </span>
          <span className="font-semibold">{a ? `${a.first_name} ${a.last_initial}.` : `${t!.club_name} ${t!.team_name}`}</span>
          {a && <span className="text-ink-soft"> · {ageGroup(a.birth_year)}</span>}
        </p>
      )}

      {reason ? (
        <p className="notice mt-5">{reason as string}</p>
      ) : (
        <div className="mt-5 space-y-4">
          <NewMessageForm
            to={to}
            athlete={athlete}
            team={team}
            name={name}
            placeholder={recruiting
              ? iAmCoach ? "Introduce yourself and your program, and say what you liked about their game." : "Introduce yourself: position, class year, club team, and a link to your highlights."
              : iAmCoach ? "Introduce yourself and your team, and say what you liked about their player." : "Ask about the team, tryouts, or open spots."}
          />
          <p className="flex gap-2 text-xs text-ink-soft">
            <ShieldCheck size={16} className="shrink-0" />
            {recruiting
              ? "This is a recruiting chat. The player's linked parent is added automatically and sees every message. Your first message goes to Requests until it's accepted."
              : iAmCoach
              ? "Your first message goes to their Requests until they accept, unless they've already sent interest in your team. Messages stay between coaches and parents; players are never messaged directly."
              : "If you haven't talked before, your message goes to the coach's Requests until they accept."}
          </p>
        </div>
      )}
    </div>
  );
}
