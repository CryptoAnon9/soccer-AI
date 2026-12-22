import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { clientForRequest, serviceClient } from "@/lib/supabase/server";
import { track } from "@/lib/analytics";
import { finishRun, latestRun, normalizeUrl, runsToday, startRun } from "@/lib/aiRuns";
import { ageGroup, LEVEL_LABEL } from "@/lib/constants";

export const runtime = "nodejs";
export const maxDuration = 120;

const DAILY_RUNS = Number(process.env.MATCH_DAILY_LIMIT || 10);
const MAX_SEARCHES = 5;

type RawMatch = {
  source: "wazza" | "web";
  opening_id?: string;
  club: string;
  team?: string;
  url?: string;
  score: number;
  reasons: string[];
  watch_out?: string;
  next_step?: string;
};

export type MatchResult = {
  source: "wazza" | "web";
  key: string;
  score: number;
  club: string;
  team?: string;
  age_group?: string;
  team_id?: string;
  url?: string;
  domain?: string;
  reasons: string[];
  watch_out?: string;
  next_step?: string;
};

/**
 * POST { athleteId?: string, description: string, town?: string }
 * Ranks (1) open spots posted on Wazza and (2) real clubs/tryouts Claude finds
 * with web search near the family's town. Web results are only returned with a URL
 * that actually came back from a search, so links can't be made up.
 */
export async function POST(req: Request) {
  const { supabase, user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ error: "Sign in to use AI Match." }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: "AI Match isn't set up yet. Add an Anthropic API key in Vercel." }, { status: 503 });

  // ---- daily cap (web search costs money) ----
  const admin = serviceClient();
  if ((await runsToday(admin, user.id)) >= DAILY_RUNS) {
    return NextResponse.json({ error: `You've used AI Match ${DAILY_RUNS} times today. Try again tomorrow.` }, { status: 429 });
  }

  const body = (await req.json().catch(() => ({}))) as { athleteId?: string; description?: string; town?: string };
  const description = (body.description ?? "").slice(0, 2000);

  let athlete: { birth_year: number; gender: string; positions: string[]; level: string; town: string | null; bio: string | null } | null = null;
  if (body.athleteId) {
    const { data } = await supabase
      .from("athletes")
      .select("birth_year, gender, positions, level, town, bio")
      .eq("id", body.athleteId)
      .eq("owner_id", user.id)
      .maybeSingle();
    athlete = data;
  }
  const { data: profile } = await supabase.from("profiles").select("town").eq("id", user.id).maybeSingle();
  const town = (body.town || athlete?.town || profile?.town || "").trim().slice(0, 80);
  if (!town && !description) {
    return NextResponse.json({ error: "Add your town (or describe where you are) so we can search nearby clubs." }, { status: 400 });
  }

  // ---- Wazza candidates ----
  let q = supabase
    .from("openings")
    .select("id, kind, positions, details, event_date, team:teams!inner(id, club_name, team_name, birth_year, gender, level, league, town, practice_schedule, annual_cost, description)")
    .eq("is_open", true)
    .limit(40);
  if (athlete) {
    q = q.gte("team.birth_year", athlete.birth_year - 1).lte("team.birth_year", athlete.birth_year + 1).in("team.gender", [athlete.gender, "coed"]);
  }
  const { data: openings } = await q;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const candidates = (openings ?? []).map((o: any) => ({
    opening_id: o.id,
    team_id: o.team.id,
    club: o.team.club_name,
    team: o.team.team_name,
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

  const player = athlete
    ? {
        age_group: `${athlete.gender} ${ageGroup(athlete.birth_year)}`,
        birth_year: athlete.birth_year,
        current_level: LEVEL_LABEL[athlete.level],
        positions: athlete.positions,
        bio: athlete.bio,
      }
    : null;

  // Saved as 'running' now, so leaving the tab (or closing the app) doesn't lose it.
  const runId = await startRun(admin, user.id, "match", { athleteId: body.athleteId ?? null, description, town });
  track(user.id, "ai_match_run", { for_player: !!body.athleteId });
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!.trim() });
  let msg: Anthropic.Message;
  try {
    msg = await anthropic.messages.create({
      model: (process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5").trim(),
      max_tokens: 4000,
      tools: [
        {
          type: "web_search_20250305",
          name: "web_search",
          max_uses: MAX_SEARCHES,
          user_location: { type: "approximate", city: town || undefined, country: "US", timezone: "America/New_York" },
        },
      ],
      system: [
        "You help youth soccer families find a good-fit team. You have two sources:",
        "1) WAZZA candidates (open spots posted on our app), given in the user message.",
        "2) The web: use web_search to find real youth soccer clubs, travel teams and upcoming tryouts near the family's town",
        "   for the player's age group and gender. Prefer official club websites and league sites (e.g. club pages, league club directories).",
        "Privacy: never put the child's name or bio details in a search query. Search only with town, age group/birth year, boys/girls, level.",
        "Ranking: weigh age group (playing up one year is fine, down usually isn't), level vs current level (one step up is a stretch,",
        "two is unrealistic), positions, drive time from the town, cost/schedule limits the family mentions, and playing-time philosophy.",
        "Be honest: if something is a weak fit, score it low. Never invent tryout dates, prices or contacts; if the web page doesn't say, say so in watch_out.",
        "For web results, url MUST be a page you actually got back from web_search. Don't list a club twice.",
        'Reply with ONLY JSON, no prose: {"matches":[{"source":"wazza"|"web","opening_id":"(wazza only)","club":"...","team":"(if known)",',
        '"url":"(web only)","score":0-100,"reasons":["..."],"watch_out":"...","next_step":"(e.g. Tryouts listed for May; register on the club site)"}],',
        '"advice":"one or two sentences"}. Return at most 8 matches, best first.',
      ].join("\n"),
      messages: [
        {
          role: "user",
          content: JSON.stringify({ town, player, family_says: description, wazza_candidates: candidates }),
        },
      ],
    });
  } catch (e) {
    console.error("match error", e);
    const out = { error: explain(e) };
    await finishRun(admin, runId, user.id, out, 0, true);
    return NextResponse.json(out, { status: 502 });
  }

  // URLs that genuinely came back from search (guards against made-up links)
  const seen = new Map<string, string>();
  let searches = 0;
  for (const block of msg.content) {
    if (block.type === "server_tool_use") searches++;
    if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
      for (const r of block.content) seen.set(normalize(r.url), r.title);
    }
  }

  // only the text written after the last search is the answer
  const lastSearch = msg.content.map((b) => b.type).lastIndexOf("web_search_tool_result");
  const text = msg.content.slice(lastSearch + 1).map((b) => (b.type === "text" ? b.text : "")).join("");
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  let parsed: { matches?: RawMatch[]; advice?: string };
  try {
    parsed = JSON.parse(json);
  } catch {
    const out = { error: "AI Match returned something unreadable. Try again." };
    await finishRun(admin, runId, user.id, out, searches, true);
    return NextResponse.json(out, { status: 502 });
  }

  const byOpening = new Map(candidates.map((c) => [c.opening_id, c]));
  const results: MatchResult[] = [];
  for (const m of parsed.matches ?? []) {
    const score = Math.max(0, Math.min(100, Math.round(Number(m.score) || 0)));
    const reasons = (m.reasons ?? []).filter((r) => typeof r === "string").slice(0, 4);
    if (m.source === "wazza" && m.opening_id && byOpening.has(m.opening_id)) {
      const c = byOpening.get(m.opening_id)!;
      results.push({ source: "wazza", key: c.opening_id, score, club: c.club, team: c.team, age_group: c.age_group, team_id: c.team_id, reasons, watch_out: m.watch_out, next_step: m.next_step });
    } else if (m.source === "web" && m.url && seen.has(normalize(m.url))) {
      let domain: string | undefined;
      try { domain = new URL(m.url).hostname.replace(/^www\./, ""); } catch { continue; }
      results.push({ source: "web", key: m.url, score, club: m.club, team: m.team, url: m.url, domain, reasons, watch_out: m.watch_out, next_step: m.next_step });
    }
  }
  results.sort((a, b) => b.score - a.score);

  const out = {
    matches: results,
    advice: parsed.advice ?? null,
    town,
    note: results.length === 0 ? "We couldn't find good matches nearby. Try adding more detail, like how far you'll drive." : undefined,
  };
  await finishRun(admin, runId, user.id, out, searches);
  return NextResponse.json(out);
}

/**
 * GET: your latest AI Match from the last day, so the page can pick up where you left off.
 * { status: "running" | "done" | "error" | "none", request?, result? }
 */
export async function GET(req: Request) {
  const { user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ status: "none" });
  const run = await latestRun(serviceClient(), user.id, "match");
  if (!run) return NextResponse.json({ status: "none" });
  return NextResponse.json({ status: run.status, request: run.request, result: run.result, started: run.created_at });
}

/** Turns Anthropic API errors into a message the site owner can act on. */
function explain(e: unknown): string {
  const err = e as { status?: number; message?: string; error?: { error?: { message?: string } } };
  const detail = (err.error?.error?.message || err.message || "").slice(0, 200);
  const d = detail.toLowerCase();
  if (err.status === 401 || d.includes("api key") || d.includes("x-api-key")) {
    return "AI Match can't connect: the Anthropic API key is missing or wrong. Check ANTHROPIC_API_KEY in Vercel (no extra spaces), then redeploy.";
  }
  if (d.includes("credit") || d.includes("billing") || d.includes("balance")) {
    return "AI Match can't run: the Anthropic account is out of credit. Add credit at console.anthropic.com under Billing.";
  }
  if (err.status === 404 || d.includes("model")) {
    return `AI Match can't run: the model name isn't available (${detail}). Check ANTHROPIC_MODEL in Vercel.`;
  }
  if (d.includes("web search") || d.includes("web_search")) {
    return "AI Match can't run: web search is turned off for this Anthropic organization. Turn it on in the Claude Console settings.";
  }
  if (err.status === 429) return "AI Match is busy right now. Wait a minute and try again.";
  if (err.status === 529 || err.status === 503) return "The AI service is overloaded right now. Try again in a minute.";
  return `AI Match couldn't finish (${err.status ?? "error"}: ${detail || "unknown"}). Try again in a minute.`;
}

const normalize = normalizeUrl;
