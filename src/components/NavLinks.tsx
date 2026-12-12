"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Clapperboard, Search, PlusCircle, Sparkles, UserRound, ShieldCheck, LogIn, Users } from "lucide-react";

type Item = { href: string; label: string; icon: typeof Search; match: (p: string) => boolean; badge?: number };

export function useItems(signedIn: boolean, isCoach: boolean, isAdmin: boolean, unread = 0): Item[] {
  const items: Item[] = [
    { href: "/", label: "Highlights", icon: Clapperboard, match: (p) => p === "/" || p.startsWith("/athletes") },
    { href: "/teams", label: "Find a team", icon: Users, match: (p) => p.startsWith("/teams") && p !== "/teams/new" },
    {
      href: !signedIn ? "/login" : isCoach ? "/teams/new" : "/upload",
      label: isCoach ? "Add team" : "Post a clip",
      icon: PlusCircle,
      match: (p) => p === "/upload" || p === "/teams/new",
    },
    { href: "/match", label: "AI Match", icon: Sparkles, match: (p) => p.startsWith("/match") },
    { href: signedIn ? "/me" : "/login", label: signedIn ? "You" : "Sign in", icon: signedIn ? UserRound : LogIn, match: (p) => p.startsWith("/me") || p === "/login" },
  ];
  if (signedIn) items.splice(4, 0, { href: "/activity", label: "Activity", icon: Bell, match: (p) => p.startsWith("/activity"), badge: unread });
  items.splice(1, 0, { href: "/search", label: "Search", icon: Search, match: (p) => p.startsWith("/search") });
  if (isAdmin) items.push({ href: "/admin", label: "Moderation", icon: ShieldCheck, match: (p) => p.startsWith("/admin") });
  return items;
}

export function SidebarLinks(props: { signedIn: boolean; isCoach: boolean; isAdmin: boolean; unread: number }) {
  const path = usePathname();
  const items = useItems(props.signedIn, props.isCoach, props.isAdmin, props.unread);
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
            {badge ? <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-red px-1.5 text-[11px] font-bold text-white">{badge > 99 ? "99+" : badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function TabBar(props: { signedIn: boolean; isCoach: boolean }) {
  const path = usePathname();
  const items = useItems(props.signedIn, props.isCoach, false).filter((i) => i.href !== "/search" && i.href !== "/activity");
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {items.map(({ href, label, icon: Icon, match }, i) => {
          const active = match(path);
          const center = i === 2;
          return (
            <Link key={label} href={href} aria-current={active ? "page" : undefined} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold">
              <span className={`grid h-8 w-12 place-items-center rounded-xl ${center ? "bg-kit text-white" : active ? "text-kit" : "text-ink-soft"}`}>
                <Icon size={center ? 20 : 22} strokeWidth={active || center ? 2.4 : 1.9} />
              </span>
              <span className={active ? "text-ink" : "text-ink-soft"}>{label.replace("Find a team", "Teams").replace("Post a clip", "Post")}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
