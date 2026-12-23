"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Bell, Bookmark, ClipboardList, Clapperboard, GraduationCap, MessageCircle, Search, PlusCircle, Shield, Sparkles, Trophy, UserRound, ShieldCheck, LogIn, Users } from "lucide-react";

type Item = { href: string; label: string; icon: typeof Search; match: (p: string) => boolean; badge?: number };

export function useItems(signedIn: boolean, isCoach: boolean, isAdmin: boolean, unread = 0, canMessage = false, messages = 0): Item[] {
  const items: (Item | false)[] = [
    { href: "/", label: "Clips", icon: Clapperboard, match: (p) => p === "/" || p.startsWith("/athletes") || p.startsWith("/clips") },
    { href: "/search", label: "Search", icon: Search, match: (p) => p.startsWith("/search") },
    { href: "/teams", label: "Find a team", icon: Users, match: (p) => p.startsWith("/teams") && p !== "/teams/new" },
    { href: "/clubs", label: "Clubs", icon: Shield, match: (p) => p.startsWith("/clubs") },
    { href: "/colleges", label: "College programs", icon: GraduationCap, match: (p) => p.startsWith("/colleges") },
    {
      // Coaches post too now: a team clip or a clip sent to a player (the upload page sends a coach
      // with no team yet to "Add team" first).
      href: !signedIn ? "/login" : "/upload",
      label: "Post a clip",
      icon: PlusCircle,
      match: (p) => p === "/upload" || p === "/teams/new",
    },
    { href: "/match", label: "AI Match", icon: Sparkles, match: (p) => p.startsWith("/match") },
    { href: "/challenges", label: "Challenges", icon: Trophy, match: (p) => p.startsWith("/challenges") },
    signedIn && { href: "/saved", label: "Saved", icon: Bookmark, match: (p) => p.startsWith("/saved") },
    isCoach && { href: "/shortlist", label: "Shortlist", icon: ClipboardList, match: (p) => p.startsWith("/shortlist") },
    canMessage && { href: "/messages", label: "Messages", icon: MessageCircle, match: (p) => p.startsWith("/messages"), badge: messages },
    signedIn && { href: "/activity", label: "Activity", icon: Bell, match: (p) => p.startsWith("/activity"), badge: unread },
    { href: signedIn ? "/me" : "/login", label: signedIn ? "You" : "Sign in", icon: signedIn ? UserRound : LogIn, match: (p) => p.startsWith("/me") || p === "/login" },
    isAdmin && { href: "/admin", label: "Moderation", icon: ShieldCheck, match: (p) => p.startsWith("/admin") },
  ];
  return items.filter(Boolean) as Item[];
}

export function SidebarLinks(props: { signedIn: boolean; isCoach: boolean; isAdmin: boolean; canMessage?: boolean; badges?: Record<string, React.ReactNode> }) {
  const path = usePathname();
  const items = useItems(props.signedIn, props.isCoach, props.isAdmin, 0, props.canMessage, 0);
  return (
    <nav className="flex flex-col gap-1">
      {items.map(({ href, label, icon: Icon, match, badge }) => {
        const active = match(path);
        return (
          <Link
            key={label}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition-colors ${
              active ? "bg-paper text-ink shadow-[inset_3px_0_0_var(--color-kit)]" : "text-ink-soft hover:bg-paper/70 hover:text-ink"
            }`}
          >
            <Icon size={20} strokeWidth={active ? 2.4 : 2} className={active ? "text-kit" : ""} />
            {label}
            {props.badges?.[href] ?? (badge ? <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-ink">{badge > 99 ? "99+" : badge}</span> : null)}
          </Link>
        );
      })}
    </nav>
  );
}

export function TabBar(props: { signedIn: boolean; isCoach: boolean }) {
  const path = usePathname();
  const router = useRouter();
  // The clip feed is the one dark screen; the tab bar goes dark with it.
  const dark = path === "/";
  const items = useItems(props.signedIn, props.isCoach, false).filter((i) => !["/search", "/activity", "/clubs", "/colleges", "/challenges", "/shortlist", "/saved", "/messages"].includes(i.href));
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  // Each tab keeps its own place (Instagram-style): leaving Teams on a filtered list or a team
  // page and coming back returns you there. Saved the moment you switch away.
  const [lastUrl, setLastUrl] = useState<Record<string, string>>({});
  const current = items.find((it) => it.match(path));
  const hrefFor = (href: string) => (current?.href === href ? href : lastUrl[href] ?? href);
  const leaving = () => {
    if (!current || current.href === "/" || current.href === "/upload") return;
    const here = window.location.pathname + window.location.search;
    setLastUrl((m) => ({ ...m, [current.href]: here }));
  };

  // Swipe left or right along the bar to move to the next or previous tab (skipping the center Post button).
  function onTouchEnd(e: React.TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const p = e.changedTouches[0];
    const dx = p.clientX - start.x, dy = p.clientY - start.y;
    const fast = Math.abs(dx) / Math.max(1, Date.now() - start.t) > 0.35;
    if (Math.abs(dx) < Math.abs(dy) * 1.5 || (Math.abs(dx) < 40 && !(fast && Math.abs(dx) > 20))) return;
    const step = dx < 0 ? 1 : -1; // finger moves left -> next tab to the right
    let i = items.findIndex((it) => it.match(path));
    if (i === -1) return;
    i += step;
    if (i === 2) i += step;
    const next = items[i];
    if (next) { leaving(); router.push(hrefFor(next.href)); }
  }

  return (
    <nav
      aria-label="Main"
      onTouchStart={(e) => { const p = e.touches[0]; touch.current = { x: p.clientX, y: p.clientY, t: Date.now() }; }}
      onTouchEnd={onTouchEnd}
      className={`fixed inset-x-0 bottom-0 z-20 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden ${dark ? "border-[#000000] bg-[#000000]/95" : "border-line bg-paper/95"}`}
    >
      <div className="mx-auto grid h-[68px] max-w-lg grid-cols-5">
        {items.map(({ href, label, icon: Icon, match }, i) => {
          const active = match(path);
          const center = i === 2;
          const tone = active ? (dark ? "text-white" : "text-kit") : dark ? "text-white/55" : "text-ink-soft";
          return (
            <Link key={label} href={hrefFor(href)} aria-label={label.replace("Find a team", "Teams").replace("Post a clip", "Post")} aria-current={active ? "page" : undefined}
              onClick={(e) => {
                if (!active) return leaving();
                // Tapping the tab you're on: from inside it (a team page, say) back to its main page;
                // on its main page, back to the top (the clip feed also refreshes on a second tap).
                if (center || path !== href) return;
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
                window.dispatchEvent(new CustomEvent("tab-reselect", { detail: href }));
              }}
              className="flex flex-col items-center justify-center gap-1 transition-transform duration-100 active:scale-90">
              {center ? (
                <span className="grid h-9 w-12 place-items-center rounded-xl bg-brand text-ink">
                  <Icon size={22} strokeWidth={2.4} />
                </span>
              ) : (
                <>
                  <Icon size={26} strokeWidth={active ? 2.4 : 1.9} className={tone} />
                  {/* with no labels, a small dot marks the current tab */}
                  <span className={`h-1 w-1 rounded-full ${active ? (dark ? "bg-white" : "bg-kit") : "bg-transparent"}`} />
                </>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
