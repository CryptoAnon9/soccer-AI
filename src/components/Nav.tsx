import Link from "next/link";
import { LogOut } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { signOut } from "@/app/actions";
import Logo from "@/components/Logo";
import { SidebarLinks, TabBar } from "@/components/NavLinks";

export async function Sidebar() {
  const { user, profile } = await getSessionProfile();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col gap-8 px-4 py-7 md:flex">
      <Link href="/" className="px-3"><Logo /></Link>
      <SidebarLinks signedIn={!!user} isCoach={profile?.role === "coach"} isAdmin={!!profile?.is_admin} />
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
  return (
    <>
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-paper/95 px-4 py-2.5 backdrop-blur md:hidden">
        <Link href="/"><Logo size={26} /></Link>
        {!user ? (
          <Link href="/login" className="btn px-4 py-1.5">Sign in</Link>
        ) : (
          <form action={signOut}>
            <button className="icon-btn" aria-label="Sign out" title="Sign out"><LogOut size={20} /></button>
          </form>
        )}
      </header>
      <TabBar signedIn={!!user} isCoach={profile?.role === "coach"} />
    </>
  );
}
