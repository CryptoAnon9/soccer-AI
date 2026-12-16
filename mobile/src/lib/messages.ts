import { supabase } from "@/lib/supabase";

export type ConversationRow = {
  conversation_id: string; other_id: string; other_name: string; other_role: "parent" | "player" | "coach";
  other_verified: boolean; status: "accepted" | "request" | "declined";
  last_body: string | null; last_sender: string | null; last_at: string; unread: boolean;
  // migration 0012: recruiting chats have a third person (the parent, or for the parent their teen)
  kind?: "direct" | "recruiting"; third_name?: string | null; other_school?: string | null;
};
export type ChatPerson = { user_id: string; display_name: string; role: "parent" | "player" | "coach"; college_school: string | null };
export type Message = {
  id: number; conversation_id: string; sender_id: string; body: string;
  athlete_id: string | null; team_id: string | null; created_at: string; pending?: boolean; failed?: boolean;
};
export type Cards = { athletes: Record<string, any>; teams: Record<string, any> };

/** Missing function/table means migration 0010 hasn't been run yet. */
export const messagingMissing = (e: { code?: string } | null) => !!e && ["PGRST202", "42883", "42P01"].includes(e.code ?? "");

export function shortTime(iso: string) {
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  if (now.getTime() - d.getTime() < 6 * 864e5) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export async function loadCards(msgs: { athlete_id: string | null; team_id: string | null }[], extra: { athlete?: string | null; team?: string | null } = {}): Promise<Cards> {
  const aIds = [...new Set([...msgs.map((m) => m.athlete_id), extra.athlete].filter(Boolean))] as string[];
  const tIds = [...new Set([...msgs.map((m) => m.team_id), extra.team].filter(Boolean))] as string[];
  const [a, t] = await Promise.all([
    aIds.length ? supabase.from("athletes").select("id, first_name, last_initial, birth_year, positions").in("id", aIds) : Promise.resolve({ data: [] }),
    tIds.length ? supabase.from("teams").select("id, club_name, team_name").in("id", tIds) : Promise.resolve({ data: [] }),
  ]);
    const map = (rows: any[] | null) => Object.fromEntries((rows ?? []).map((r) => [r.id, r]));
  return { athletes: map(a.data), teams: map(t.data) };
}
