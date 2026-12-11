import Link from "next/link";
import { getSessionProfile } from "@/lib/supabase/server";
import { signOut } from "@/app/actions";

export default async function Nav() {
  const { user, profile } = await getSessionProfile();
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <Link href="/" className="text-lg font-black tracking-tight text-pitch">⚽ Pitchside</Link>
          {user ? (
            <form action={signOut}>
              <button className="text-sm text-neutral-500 hover:text-neutral-900">Sign out</button>
            </form>
          ) : (
            <Link href="/login" className="btn">Sign in</Link>
          )}
        </div>
      </header>
      {/* bottom tab bar, app-style */}
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-neutral-200 bg-white">
        <div className="mx-auto grid max-w-2xl grid-cols-5 text-center text-xs font-medium">
          <Link href="/" className="py-3">🎬<br />Feed</Link>
          <Link href="/teams" className="py-3">🔎<br />Teams</Link>
          <Link href={profile && profile.role !== "coach" ? "/upload" : user ? "/teams/new" : "/login"} className="py-3 text-pitch">
            ➕<br />{profile?.role === "coach" ? "Team" : "Post"}
          </Link>
          <Link href="/match" className="py-3">✨<br />AI Match</Link>
          <Link href={user ? "/me" : "/login"} className="py-3">👤<br />Me</Link>
        </div>
      </nav>
    </>
  );
}
