import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { messagingMissing, type ConversationRow } from "@/lib/messages";
import InboxList from "@/components/InboxList";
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
  const shown = tab === "requests" ? requests : chats;

  return (
    <div className="mx-auto max-w-2xl">
      <LiveRefresh channel="inbox" />
      <h1 className="display-lg">Messages</h1>
      <nav aria-label="Inbox" className="mt-4 flex gap-6 border-b border-line text-[15px] font-bold">
        {[
          { key: "messages", href: "/messages", label: "Chats", n: chats.filter((c) => c.unread).length },
          { key: "requests", href: "/messages?tab=requests", label: "Requests", n: requests.length },
        ].map((t) => (
          <Link key={t.key} href={t.href} aria-current={tab === t.key ? "page" : undefined}
            className={`-mb-px flex items-center gap-2 border-b-2 pb-2.5 ${tab === t.key ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink"}`}>
            {t.label}
            {t.n > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 text-[11px] text-white">{t.n}</span>}
          </Link>
        ))}
      </nav>

      {tab === "requests" && requests.length > 0 && (
        <p className="mt-4 text-sm text-ink-soft">People you haven&apos;t talked to yet. They won&apos;t know you&apos;ve seen their message unless you reply.</p>
      )}

      <InboxList rows={shown} me={user.id} tab={tab} isCoach={profile?.role === "coach"} />
    </div>
  );
}
