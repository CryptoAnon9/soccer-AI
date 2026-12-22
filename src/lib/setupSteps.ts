import type { SupabaseClient } from "@supabase/supabase-js";

export type SetupStep = { key: string; title: string; text: string; href: string; done: boolean };

const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
  const r = await q;
  return r.error ? 0 : r.count ?? 0;
};

/**
 * "Ideas to try" for a new account (bottom of the You page) for a new account, worked out from what they've actually done.
 * Returns null once the account is over 30 days old (by then it's noise).
 */
export async function setupSteps(supabase: SupabaseClient, user: { id: string }, profile: { role: string; created_at?: string | null }): Promise<SetupStep[] | null> {
  if (profile.created_at && Date.now() - new Date(profile.created_at).getTime() > 30 * 86400e3) return null;
  const head = { count: "exact" as const, head: true };

  if (profile.role === "coach") {
    const { data: teams } = await supabase.from("teams").select("id").eq("coach_id", user.id);
    const ids = (teams ?? []).map((t) => t.id as string);
    const first = ids[0];
    const [players, openings, updates] = ids.length
      ? await Promise.all([
          count(supabase.from("team_players").select("athlete_id", head).in("team_id", ids)),
          count(supabase.from("openings").select("id", head).in("team_id", ids)),
          count(supabase.from("team_posts").select("id", head).eq("author_id", user.id)),
        ])
      : [0, 0, 0];
    const team = first ? `/teams/${first}` : "/teams/new";
    return [
      { key: "team", title: "Add your team", text: "Age group, level, where you practice", href: "/teams/new", done: ids.length > 0 },
      { key: "invite", title: "Invite your families", text: "Share the team link or show the QR code at practice", href: team, done: players > 0 },
      { key: "opening", title: "Post an opening", text: "A tryout, open roster spot or guest-player call", href: team, done: openings > 0 },
      { key: "update", title: "Post a team update", text: "Schedule changes and game info go to every family", href: team, done: updates > 0 },
    ];
  }

  // Parents (and their linked teens' cards) and players.
  const { data: links } = await supabase.from("guardian_links").select("player_id").eq("parent_id", user.id).eq("status", "accepted");
  const owners = [user.id, ...(links ?? []).map((l) => l.player_id as string)];
  const { data: cards } = await supabase.from("athletes").select("id").in("owner_id", owners);
  const cardIds = (cards ?? []).map((c) => c.id as string);
  const [clips, follows, teams] = await Promise.all([
    count(supabase.from("posts").select("id", head).eq("author_id", user.id)),
    count(supabase.from("follows").select("athlete_id", head).eq("follower_id", user.id)),
    cardIds.length ? count(supabase.from("team_players").select("team_id", head).in("athlete_id", cardIds)) : Promise.resolve(0),
  ]);
  return [
    { key: "card", title: profile.role === "parent" ? "Add your player" : "Make your player card", text: "First name and last initial only", href: "/athletes/new", done: cardIds.length > 0 },
    { key: "clip", title: "Post a highlight", text: "A goal, a save, a skill. Even 10 seconds works", href: "/upload", done: clips > 0 },
    { key: "follow", title: "Follow a few players", text: "Their new clips show up in your Following feed", href: "/?feed=following", done: follows >= 3 },
    { key: "team", title: "Join your team", text: "Use your coach's link or code, or find a new team", href: "/join", done: teams > 0 },
  ];
}
