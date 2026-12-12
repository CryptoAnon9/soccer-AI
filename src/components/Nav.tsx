import Link from "next/link";
import { Bell, LogOut, Search } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { signOut } from "@/app/actions";
import Logo from "@/components/Logo";
import { SidebarLinks, TabBar } from "@/components/NavLinks";

async function unreadCount() {
  const { supabase, user } = await getSessionProfile();
  if (!user) return 0;
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("read_at", null);
  return count ?? 0;
}

export async function Sidebar() {
  const { user, profile } = await getSessionProfile();
  const unread = await unreadCount();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col gap-8 px-4 py-7 md:flex">
      <Link href="/" className="px-3"><Logo /></Link>
      <SidebarLinks signedIn={!!user} isCoach={profile?.role === "coach"} isAdmin={!!profile?.is_admin} unread={unread} />
      <div className="mt-auto space-y-3 px-3 text-xs text-ink-soft">
        {user && (
          <form action={signOut}>
            <button className="flex items-center gap-2 font-semibold hover:text-ink"><LogOut size={15} /> Sign out</button>
          </form>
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
  const unread = await unreadCount();
  return (
    <>
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-paper/95 px-4 py-2.5 backdrop-blur md:hidden">
        <Link href="/"><Logo size={26} /></Link>
        <div className="flex items-center">
          <Link href="/search" className="icon-btn" aria-label="Search"><Search size={20} /></Link>
          {!user ? (
            <Link href="/login" className="btn ml-1 px-4 py-1.5">Sign in</Link>
          ) : (
            <>
              <Link href="/activity" className="icon-btn relative" aria-label={unread ? `Activity, ${unread} new` : "Activity"}>
                <Bell size={20} />
                {unread > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-ink px-1 text-[10px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
              </Link>
              <form action={signOut}>
                <button className="icon-btn" aria-label="Sign out" title="Sign out"><LogOut size={20} /></button>
              </form>
            </>
          )}
        </div>
      </header>
      <TabBar signedIn={!!user} isCoach={profile?.role === "coach"} />
    </>
  );
}
