import Link from "next/link";
import { redirect } from "next/navigation";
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

  // Both at once: the chat list, and (for a teen) whether a parent is linked.
  const [{ data, error }, { data: links }] = await Promise.all([
    supabase.rpc("my_conversations"),
    profile?.role === "player" ? supabase.rpc("my_guardian_links") : Promise.resolve({ data: null }),
  ]);
  if (messagingMissing(error)) {
    return (
      <div className="mx-auto max-w-xl py-10 text-center">
        <h1 className="display-md">Messages are almost ready</h1>
        <p className="mt-2 text-ink-soft">The database update for messaging (migration 0010) hasn&apos;t been run yet.</p>
      </div>
    );
  }
  const rows = (data ?? []) as ConversationRow[];
  // A teen needs a linked parent before any recruiting messages can flow.
  const needsParent = profile?.role === "player" && !((links ?? []) as { status: string }[]).some((l) => l.status === "accepted");
  const chats = rows.filter((r) => r.status === "accepted");
  const requests = rows.filter((r) => r.status === "request");

  return (
    <div className="mx-auto max-w-2xl">
      <LiveRefresh channel="inbox" />
      <h1 className="display-lg">Messages</h1>
      {needsParent && (
        <p className="notice mt-4">
          You can message college coaches once a parent is linked. They&apos;re included in every chat. <Link href="/me#parent" className="font-semibold underline">Link a parent</Link>
        </p>
      )}
      <InboxTabs chats={chats} requests={requests} me={user.id} isCoach={profile?.role === "coach"} role={profile?.role} initial={tab} />
    </div>
  );
}
