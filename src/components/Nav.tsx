import Link from "next/link";
import { cache, Suspense } from "react";
import { Bell, LogOut, MessageCircle, Search } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import Logo from "@/components/Logo";
import { SidebarLinks, TabBar } from "@/components/NavLinks";
import MobileHeader from "@/components/MobileHeader";
import SignOutForm from "@/components/SignOutForm";

/** Unread activity and messages (unread chats plus new requests; 0 before migration 0010). Fetched once per request. */
const counts = cache(async () => {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { unread: 0, messages: 0 };
  const [{ count }, { data, error }] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("read_at", null),
    supabase.rpc("message_counts"),
  ]);
  const m = !error && data?.[0] ? (data[0].unread ?? 0) + (data[0].requests ?? 0) : 0;
  return { unread: count ?? 0, messages: m };
});

/** A count bubble that streams in after the page, so the page never waits on it. */
async function CountBadge({ kind, variant }: { kind: "unread" | "messages"; variant: "sidebar" | "icon" }) {
  const n = (await counts())[kind];
  if (!n) return null;
  return variant === "sidebar"
    ? <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-white">{n > 99 ? "99+" : n}</span>
    : <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">{n > 9 ? "9+" : n}</span>;
}
const badge = (kind: "unread" | "messages", variant: "sidebar" | "icon") => (
  <Suspense fallback={null}><CountBadge kind={kind} variant={variant} /></Suspense>
);

export async function Sidebar() {
  const { user, profile } = await getSessionProfile();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col gap-8 px-4 py-7 md:flex">
      <Link href="/" className="px-3"><Logo /></Link>
      <SidebarLinks signedIn={!!user} isCoach={profile?.role === "coach"} isAdmin={!!profile?.is_admin} canMessage={!!user} badges={{ "/messages": badge("messages", "sidebar"), "/activity": badge("unread", "sidebar") }} />
      <div className="mt-auto space-y-3 px-3 text-xs text-ink-soft">
        {user && (
          <SignOutForm>
            <button className="flex items-center gap-2 font-semibold hover:text-ink"><LogOut size={15} /> Sign out</button>
          </SignOutForm>
        )}
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <Link href="/terms" className="hover:text-ink">Terms</Link>
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <Link href="/support" className="hover:text-ink">Contact & safety</Link>
        </div>
      </div>
    </aside>
  );
}

export async function MobileBars() {
  const { user, profile } = await getSessionProfile();
  return (
    <>
      <MobileHeader>
        <Link href="/"><Logo size={26} /></Link>
        <div className="flex items-center">
          <Link href="/search" className="icon-btn" aria-label="Search"><Search size={20} /></Link>
          {!user ? (
            <Link href="/login" className="btn ml-1 px-4 py-1.5">Sign in</Link>
          ) : (
            <>
              {user && (
                <Link href="/messages" className="icon-btn relative" aria-label="Messages">
                  <MessageCircle size={20} />
                  {badge("messages", "icon")}
                </Link>
              )}
              <Link href="/activity" className="icon-btn relative" aria-label="Activity">
                <Bell size={20} />
                {badge("unread", "icon")}
              </Link>
              <SignOutForm>
                <button className="icon-btn" aria-label="Sign out" title="Sign out"><LogOut size={20} /></button>
              </SignOutForm>
            </>
          )}
        </div>
      </MobileHeader>
      <TabBar signedIn={!!user} isCoach={profile?.role === "coach"} />
    </>
  );
}
