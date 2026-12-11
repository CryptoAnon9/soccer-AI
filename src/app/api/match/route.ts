import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { clientForRequest } from "@/lib/supabase/server";
import { ageGroup, LEVEL_LABEL } from "@/lib/constants";

export const runtime = "nodejs";

/**
 * POST { athleteId?: string, description: string }
 * Pulls open openings near the player's age, asks Claude to rank fit, returns
 * [{ opening_id, team_id, score, reasons, watch_out }].
 */
export async function POST(req: Request) {
  const { supabase, user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: "AI matching isn't configured yet" }, { status: 503 });

  const body = (await req.json().catch(() => ({}))) as { athleteId?: string; description?: string };
  const description = (body.description ?? "").slice(0, 2000);

  let athlete: Record<string, unknown> | null = null;
  if (body.athleteId) {
    const { data } = await supabase
      .from("athletes")
      .select("birth_year, gender, positions, level, town, bio")
      .eq("id", body.athleteId)
      .eq("owner_id", user.id)
      .maybeSingle();
    athlete = data;
  }

  // Candidate pool: same birth year ±1 (playing up/down), same gender (or coed).
  let q = supabase
    .from("openings")
    .select("id, kind, positions, details, event_date, team:teams!inner(id, club_name, team_name, birth_year, gender, level, league, town, practice_schedule, annual_cost, description)")
    .eq("is_open", true)
    .limit(60);
  if (athlete) {
    const by = athlete.birth_year as number;
    q = q.gte("team.birth_year", by - 1).lte("team.birth_year", by + 1).in("team.gender", [athlete.gender as string, "coed"]);
  }
  const { data: openings } = await q;
  if (!openings?.length) return NextResponse.json({ matches: [], note: "No open spots for that age group yet." });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const candidates = openings.map((o: any) => ({
    opening_id: o.id,
    team_id: o.team.id,
    team: `${o.team.club_name} ${o.team.team_name}`,
    age_group: `${o.team.gender} ${ageGroup(o.team.birth_year)} (${o.team.birth_year})`,
    level: LEVEL_LABEL[o.team.level],
    league: o.team.league,
    town: o.team.town,
    practice: o.team.practice_schedule,
    cost: o.team.annual_cost,
    team_description: o.team.description,
    opening_type: o.kind,
    positions_needed: o.positions,
    opening_details: o.details,
    date: o.event_date,
  }));

  const anthropic = new Anthropic();
  const msg = await anthropic.messages.create({
    model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
    max_tokens: 2000,
    system:
      "You help youth soccer families on Long Island find a good-fit team. Rank the candidate openings for this player. " +
      "Weigh: age group (playing up one year is fine, down is usually not allowed), competitive level vs. current level " +
      "(one step up is a stretch goal, two steps is unrealistic), positions needed, town/drive time, cost and schedule constraints " +
      "the family mentions, and coaching/playing-time philosophy. Be honest: if nothing fits well, say so with low scores. " +
      'Reply with ONLY JSON: {"matches":[{"opening_id":"...","team_id":"...","score":0-100,"reasons":["..."],"watch_out":"..."}],"advice":"one or two sentences"}. ' +
      "Return at most 5 matches, best first. Only use opening_ids from the candidates.",
    messages: [
      {
        role: "user",
        content: JSON.stringify({ player: athlete, family_says: description, candidates }),
      },
    ],
  });

  const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  try {
    const parsed = JSON.parse(json) as { matches: { opening_id: string; team_id: string; score: number; reasons: string[]; watch_out?: string }[]; advice?: string };
    const valid = new Map(candidates.map((c) => [c.opening_id, c]));
    const matches = parsed.matches
      .filter((m) => valid.has(m.opening_id))
      .map((m) => ({ ...m, team_id: valid.get(m.opening_id)!.team_id, team: valid.get(m.opening_id)!.team, age_group: valid.get(m.opening_id)!.age_group }));
    return NextResponse.json({ matches, advice: parsed.advice ?? null });
  } catch {
    return NextResponse.json({ error: "AI returned an unreadable answer, try again" }, { status: 502 });
  }
}
