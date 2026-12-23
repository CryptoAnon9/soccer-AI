import Link from "next/link";
import { redirect } from "next/navigation";
import { Award, Bell, Clapperboard, Film, CalendarCheck, Check, Eye, Heart, Megaphone, MessageCircle, Search, Shirt, Trophy, UserPlus, X } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { athleteName } from "@/lib/constants";
import MarkRead from "@/components/MarkRead";
import PushToggle from "@/components/PushToggle";

export const dynamic = "force-dynamic";

const ICON = { like: Heart, comment: MessageCircle, follow: UserPlus, interest: Search, invited: Check, declined: X, endorsement: Award, rsvp: CalendarCheck, challenge: Trophy, club_post: Megaphone, view: Eye, team_join: Shirt, team_post: Megaphone, new_clip: Clapperboard, reel_ready: Film } as const;

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 604800) return `${Math.round(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function describe(n: any, actorHref?: string): { text: React.ReactNode; href: string } {
  // The person's name opens their page (their player card, or their team for a coach) when they have one.
  const name = n.actor?.display_name ?? "Someone";
  const who = actorHref
    ? <Link href={actorHref} className="relative z-10 font-bold underline-offset-2 hover:underline">{name}</Link>
    : <strong>{name}</strong>;
  const player = n.athlete ? athleteName(n.athlete) : "your player";
  const team = n.team ? `${n.team.club_name} ${n.team.team_name}` : "a team";
  switch (n.type) {
    case "like": return { text: <>{who} liked {player}&apos;s clip</>, href: `/clips/${n.post_id}` };
    case "comment": return { text: <>{who} commented: &ldquo;{n.body}&rdquo;</>, href: `/clips/${n.post_id}` };
    case "follow": return { text: <>{who} started following {player}</>, href: `/athletes/${n.athlete_id}` };
    case "interest": return { text: <>{player} is interested in {team}{n.body ? <>: &ldquo;{n.body}&rdquo;</> : null}</>, href: `/teams/${n.team_id}` };
    case "invited": return { text: <><strong>{team}</strong> invited {player}{n.body ? <>: &ldquo;{n.body}&rdquo;</> : null}</>, href: `/teams/${n.team_id}` };
    case "declined": return { text: <><strong>{team}</strong> replied about {player}{n.body ? <>: &ldquo;{n.body}&rdquo;</> : null}</>, href: `/teams/${n.team_id}` };
    case "endorsement": return { text: <>{who} endorsed {player}: {n.body}</>, href: `/athletes/${n.athlete_id}` };
    case "rsvp": return { text: <>{player} is going to {team}&apos;s tryout</>, href: `/teams/${n.team_id}` };
    case "challenge": return { text: <>{n.body}</>, href: "/challenges" };
    case "guardian": return { text: <>{who} {n.body}</>, href: "/me#parent" };
    case "view": return { text: <>{who}{n.body}</>, href: `/athletes/${n.athlete_id}` };
    case "team_join": return { text: <>{n.body ?? `${player} joined ${team}`}</>, href: `/teams/${n.team_id}` };
    case "reel_ready": return { text: <>{n.body ?? "Your highlight reel is ready"}</>, href: `/athletes/${n.athlete_id}/reel` };
    case "new_clip": return { text: <>{player} posted a new clip</>, href: `/clips/${n.post_id}` };
    case "team_post": return { text: <><strong>{team}</strong>: {n.body}</>, href: `/teams/${n.team_id}` };
    default: return { text: <>{n.body}</>, href: "/" };
  }
}

export default async function ActivityPage() {
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");
  const { data } = await supabase
    .from("notifications")
    .select("id, type, body, read_at, created_at, post_id, athlete_id, team_id, actor_id, actor:profiles!notifications_actor_id_fkey(display_name, role), athlete:athletes(first_name, last_initial), team:teams(club_name, team_name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(80);
  const items = data ?? [];
  const unread = items.some((n) => !n.read_at);

  // Where each person's name should go: a family's player card, or a coach's team.
  const actorIds = [...new Set(items.map((n) => n.actor_id as string | null).filter((x): x is string => !!x))];
  const [{ data: cards }, { data: teams }] = actorIds.length
    ? await Promise.all([
        supabase.from("athletes").select("id, owner_id, created_at").in("owner_id", actorIds).order("created_at"),
        supabase.from("teams").select("id, coach_id, created_at").in("coach_id", actorIds).order("created_at"),
      ])
    : [{ data: [] }, { data: [] }];
  const pageOf = new Map<string, string>();
  for (const t of teams ?? []) if (!pageOf.has(t.coach_id)) pageOf.set(t.coach_id, `/teams/${t.id}`);
  for (const c of cards ?? []) if (!pageOf.has(c.owner_id)) pageOf.set(c.owner_id, `/athletes/${c.id}`);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="display-lg">Activity</h1>
      <PushToggle variant="banner" />
      {unread && <MarkRead />}
      {items.length === 0 ? (
        <div className="panel px-6 py-14 text-center">
          <Bell size={28} className="mx-auto text-ink-soft" />
          <p className="display-sm mt-3">Nothing yet</p>
          <p className="mt-1 text-ink-soft">Likes, comments, new followers and replies from coaches show up here.</p>
        </div>
      ) : (
        <div className="panel overflow-hidden">
          {items.map((n) => {
            const { text, href } = describe(n, n.actor_id ? pageOf.get(n.actor_id) : undefined);
            const Icon = ICON[n.type as keyof typeof ICON] ?? Bell;
            const highlight = n.type === "invited";
            // The whole row opens the notification; the person's name inside it is its own link on top.
            return (
              <div key={n.id} className={`row relative flex items-start gap-3 px-4 py-3.5 hover:bg-field/60 active:bg-field ${!n.read_at ? "bg-kit-wash/50" : ""}`}>
                <Link href={href} className="absolute inset-0" aria-label="Open notification" />
                <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${highlight ? "bg-ink text-white" : "bg-field text-ink"}`}>
                  <Icon size={18} className={n.type === "like" ? "fill-ink text-ink" : ""} />
                </span>
                <span className="min-w-0 flex-1 text-[15px] leading-snug">{text}</span>
                <span className="shrink-0 text-xs font-semibold text-ink-soft">{ago(n.created_at)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
