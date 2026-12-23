import { notFound, redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { loadCards, messagingMissing, type ChatPerson, type ConversationRow, type Message } from "@/lib/messages";
import ChatView from "@/components/ChatView";
import { pagesFor } from "@/lib/people";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chat" };

export default async function ChatPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ athlete?: string; team?: string }>;
}) {
  const { id } = await params;
  const { athlete, team } = await searchParams;
  const { supabase, user } = await getSessionProfile();
  if (!user) redirect("/login");

  // The chat, its messages and who's in it all load together (members-only rules keep strangers out).
  const [{ data: rows, error }, { data }, { data: people }] = await Promise.all([
    supabase.rpc("my_conversations", { include_declined: true }),
    supabase
      .from("messages")
      .select("id, conversation_id, sender_id, body, athlete_id, team_id, created_at")
      .eq("conversation_id", id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.rpc("conversation_people", { conv: id }), // migration 0012; null before it
  ]);
  if (messagingMissing(error)) redirect("/messages");
  const conv = ((rows ?? []) as ConversationRow[]).find((r) => r.conversation_id === id);
  if (!conv) notFound();
  const messages = ((data ?? []) as Message[]).reverse();
  const [cards, pages] = await Promise.all([loadCards(supabase, messages, { athlete, team }), pagesFor(supabase, [conv.other_id])]);

  return <ChatView conv={conv} me={user.id} initial={messages} cards={cards} pending={{ athlete: athlete ?? null, team: team ?? null }} people={(people ?? []) as ChatPerson[]} otherPage={pages.get(conv.other_id) ?? null} />;
}
