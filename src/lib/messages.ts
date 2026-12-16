import type { SupabaseClient } from "@supabase/supabase-js";

/** One row in the inbox (from the my_conversations() database function). */
export type ConversationRow = {
  conversation_id: string;
  other_id: string;
  other_name: string;
  other_role: "parent" | "player" | "coach";
  other_verified: boolean;
  status: "accepted" | "request" | "declined";
  last_body: string | null;
  last_sender: string | null;
  last_at: string;
  unread: boolean;
  // migration 0012: recruiting chats include a third person (the parent, or for the parent their teen)
  kind?: "direct" | "recruiting";
  third_name?: string | null;
  other_school?: string | null;
};

/** Everyone in a chat (from conversation_people(), migration 0012). */
export type ChatPerson = { user_id: string; display_name: string; role: "parent" | "player" | "coach"; college_school: string | null };

export type Message = {
  id: number;
  conversation_id: string;
  sender_id: string;
  body: string;
  athlete_id: string | null;
  team_id: string | null;
  created_at: string;
};

/** The "About Ava M." / "About SHSC U13 Girls" cards that can ride along with a message. */
export type ContextCards = {
  athletes: Record<string, { id: string; first_name: string; last_initial: string; birth_year: number; positions: string[] }>;
  teams: Record<string, { id: string; club_name: string; team_name: string }>;
};

/** True when the messaging tables aren't there yet (migration 0010 not run). */
export const messagingMissing = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === "PGRST202" || error.code === "42883" || error.code === "42P01" || /my_conversations|message_counts|does not exist/i.test(error.message ?? ""));

export async function loadCards(supabase: SupabaseClient, messages: Pick<Message, "athlete_id" | "team_id">[], extra: { athlete?: string | null; team?: string | null } = {}): Promise<ContextCards> {
  const aIds = [...new Set([...messages.map((m) => m.athlete_id), extra.athlete].filter(Boolean) as string[])];
  const tIds = [...new Set([...messages.map((m) => m.team_id), extra.team].filter(Boolean) as string[])];
  const [{ data: athletes }, { data: teams }] = await Promise.all([
    aIds.length ? supabase.from("athletes").select("id, first_name, last_initial, birth_year, positions").in("id", aIds) : Promise.resolve({ data: [] }),
    tIds.length ? supabase.from("teams").select("id, club_name, team_name").in("id", tIds) : Promise.resolve({ data: [] }),
  ]);
  return {
    athletes: Object.fromEntries((athletes ?? []).map((a) => [a.id, a])),
    teams: Object.fromEntries((teams ?? []).map((t) => [t.id, t])),
  };
}

/** "2:14 PM", "Yesterday", "Mon", "Dec 3" */
export function shortTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (days === 0) return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
