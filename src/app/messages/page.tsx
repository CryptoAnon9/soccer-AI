import { redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { messagingMissing, type ConversationRow } from "@/lib/messages";
import InboxTabs from "@/components/InboxTabs";
import LiveRefresh from "@/components/LiveRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Messages" };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  const tab = (await searchParams).tab === "requests" ? "requests" : "messages";

  if (profile?.role === "player") {
    return (
      <div className="mx-auto max-w-xl py-10 text-center">
        <MessageCircle size={36} className="mx-auto text-line" />
        <h1 className="display-md mt-3">Messages are for coaches and parents</h1>
        <p className="mt-2 text-ink-soft">To keep players safe, coaches contact players through a parent or guardian. Ask yours to set up a Pitchside account.</p>
      </div>
    );
  }

  const { data, error } = await supabase.rpc("my_conversations");
  if (messagingMissing(error)) {
    return (
      <div className="mx-auto max-w-xl py-10 text-center">
        <h1 className="display-md">Messages are almost ready</h1>
        <p className="mt-2 text-ink-soft">The database update for messaging (migration 0010) hasn&apos;t been run yet.</p>
      </div>
    );
  }
  const rows = (data ?? []) as ConversationRow[];
  const chats = rows.filter((r) => r.status === "accepted");
  const requests = rows.filter((r) => r.status === "request");

  return (
    <div className="mx-auto max-w-2xl">
      <LiveRefresh channel="inbox" />
      <h1 className="display-lg">Messages</h1>
      <InboxTabs chats={chats} requests={requests} me={user.id} isCoach={profile?.role === "coach"} initial={tab} />
    </div>
  );
}
