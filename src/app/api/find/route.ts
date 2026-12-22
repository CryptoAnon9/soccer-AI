import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { clientForRequest, serviceClient } from "@/lib/supabase/server";
import { track } from "@/lib/analytics";
import { finishRun, latestRun, normalizeUrl, runsToday, sharedResult, startRun } from "@/lib/aiRuns";
import { ageGroup, LEVEL_LABEL } from "@/lib/constants";

export const runtime = "nodejs";
export const maxDuration = 120;

const DAILY_RUNS = Number(process.env.MATCH_DAILY_LIMIT || 10);
const MAX_SEARCHES = 5;
const KINDS = ["tryout", "guest", "roster"] as const;
const KIND_WORDS: Record<string, string> = {
  tryout: "upcoming tryouts and ID/evaluation sessions",
  guest: "guest player requests (teams looking for guest players for tournaments or games)",
  roster: "teams with open roster spots looking for players",
  any: "upcoming tryouts, guest player requests, and teams with open roster spots",
};

export type WebFind = {
  key: string;
  kind: "tryout" | "guest" | "roster" | "other";
  title: string;
  club: string;
  age_group?: string;
  when?: string;
  where?: string;
  summary: string;
  url: string;
  domain: string;
  source: "club site" | "league site" | "facebook" | "instagram" | "other";
};
export type FindResult = { finds?: WebFind[]; note?: string; error?: string; town?: string; searched_at?: string };

type Params = { kind: string; birth_year: number | null; gender: string | null; level: string | null; town: string };

function readParams(input: Record<string, unknown>): Params {
  const kind = KINDS.includes(String(input.kind) as (typeof KINDS)[number]) ? String(input.kind) : "any";
  const by = Number(input.birth_year);
  const gender = ["boys", "girls", "coed"].includes(String(input.gender)) ? String(input.gender) : null;
  const level = input.level && LEVEL_LABEL[String(input.level)] ? String(input.level) : null;
  return { kind, birth_year: by >= 2000 && by <= 2030 ? by : null, gender, level, town: String(input.town ?? "").trim().slice(0, 80) };
}
/** Same search = same key, so results can be shared between families for a few hours. */
const keyOf = (p: Params) => [p.kind, p.birth_year ?? "", p.gender ?? "", p.level ?? "", p.town.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()].join("|");

const sourceOf = (domain: string): WebFind["source"] =>
  /(^|\.)facebook\.com$|(^|\.)fb\.com$/.test(domain) ? "facebook" : /(^|\.)instagram\.com$/.test(domain) ? "instagram" : "other";

/**
 * GET ?kind=&birth_year=&gender=&level=&town=
 * A saved result for this exact search: shared (anyone's, last 6 hours) or your own (running/done).
 */
export async function GET(req: Request) {
  const p = readParams(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.town) return NextResponse.json({ status: "none" });
  const admin = serviceClient();
  const key = keyOf(p);
  const shared = await sharedResult(admin, "find", key);
  if (shared) return NextResponse.json({ status: "done", result: shared.result });
  const { user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ status: "none" });
  const mine = await latestRun(admin, user.id, "find", key);
  return NextResponse.json(mine ? { status: mine.status, result: mine.result } : { status: "none" });
}

/**
 * POST { kind, birth_year, gender, level, town }
 * Searches club sites, league pages and public social posts for tryouts, guest-player calls and
 * open roster spots near the town. Every link returned actually came back from a web search.
 */
export async function POST(req: Request) {
  const { user } = await clientForRequest(req);
  if (!user) return NextResponse.json({ error: "Sign in to search the web for teams." }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: "Web search isn't set up yet. Add an Anthropic API key in Vercel." }, { status: 503 });

  const p = readParams((await req.json().catch(() => ({}))) as Record<string, unknown>);
  if (!p.town) return NextResponse.json({ error: "Add a town so we know where to look." }, { status: 400 });
  const admin = serviceClient();
  const key = keyOf(p);

  // Someone searched the same thing recently: answer instantly, no cost, no daily-cap use.
  const shared = await sharedResult(admin, "find", key);
  if (shared) return NextResponse.json(shared.result);
  if ((await runsToday(admin, user.id)) >= DAILY_RUNS) {
    return NextResponse.json({ error: `You've used AI searches ${DAILY_RUNS} times today. Try again tomorrow.` }, { status: 429 });
  }

  const runId = await startRun(admin, user.id, "find", p, key);
  track(user.id, "web_search_run", { kind: p.kind ?? "any" });
  const today = new Date().toISOString().slice(0, 10);
  const who = [
    p.gender ? (p.gender === "coed" ? "coed" : p.gender) : "boys or girls",
    p.birth_year ? `${ageGroup(p.birth_year)} (birth year ${p.birth_year})` : "any youth age group",
    p.level ? LEVEL_LABEL[p.level] : "any level",
  ].join(", ");

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!.trim() });
  let msg: Anthropic.Message;
  try {
    msg = await anthropic.messages.create({
      model: (process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5").trim(),
      max_tokens: 3500,
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: MAX_SEARCHES, user_location: { type: "approximate", city: p.town, country: "US", timezone: "America/New_York" } }],
      system: [
        "You find youth soccer opportunities for families. Use web_search to find " + KIND_WORDS[p.kind] + ",",
        `for ${who}, within about 30 minutes' drive of ${p.town}. Today is ${today}: only include things that are upcoming or still open,`,
        "or recurring ones whose page doesn't show they've ended.",
        "Look in several places: club websites (tryout and registration pages), league and tournament sites, and public social posts",
        "(Facebook pages and groups, Instagram) — search engines index many of these, so include queries like",
        '"<age group> <boys/girls> soccer tryouts <town>", "guest player needed <age group> soccer <area>", "<town> soccer club open roster spots".',
        "Never invent dates, places, prices or contacts: if the page doesn't say, leave the field out.",
        "url MUST be a page you actually got back from web_search. One entry per opportunity; don't repeat a club for the same thing.",
        'Reply with ONLY JSON: {"finds":[{"kind":"tryout"|"guest"|"roster"|"other","title":"short headline","club":"club or team name",',
        '"age_group":"as stated","when":"date/time as stated","where":"place as stated","summary":"one sentence: what it is and how to sign up",',
        '"url":"...","source":"club site"|"league site"|"facebook"|"instagram"|"other"}]}. At most 10, soonest and closest first.',
      ].join("\n"),
      messages: [{ role: "user", content: JSON.stringify({ looking_for: p.kind, player: who, town: p.town }) }],
    });
  } catch (e) {
    console.error("find error", e);
    const out: FindResult = { error: "The web search couldn't finish. Try again in a minute." };
    await finishRun(admin, runId, user.id, out, 0, true);
    return NextResponse.json(out, { status: 502 });
  }

  const seen = new Set<string>();
  let searches = 0;
  for (const block of msg.content) {
    if (block.type === "server_tool_use") searches++;
    if (block.type === "web_search_tool_result" && Array.isArray(block.content)) for (const r of block.content) seen.add(normalizeUrl(r.url));
  }
  const lastSearch = msg.content.map((b) => b.type).lastIndexOf("web_search_tool_result");
  const text = msg.content.slice(lastSearch + 1).map((b) => (b.type === "text" ? b.text : "")).join("");
  let parsed: { finds?: Partial<WebFind>[] } = {};
  try {
    parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch {
    const out: FindResult = { error: "The web search came back unreadable. Try again." };
    await finishRun(admin, runId, user.id, out, searches, true);
    return NextResponse.json(out, { status: 502 });
  }

  const finds: WebFind[] = [];
  const used = new Set<string>();
  for (const f of parsed.finds ?? []) {
    if (!f.url || !seen.has(normalizeUrl(f.url)) || used.has(normalizeUrl(f.url))) continue; // only real links, once each
    let domain: string;
    try { domain = new URL(f.url).hostname.replace(/^www\./, ""); } catch { continue; }
    used.add(normalizeUrl(f.url));
    const kind = (["tryout", "guest", "roster"] as const).includes(f.kind as "tryout") ? (f.kind as WebFind["kind"]) : "other";
    const social = sourceOf(domain);
    finds.push({
      key: f.url,
      kind,
      title: String(f.title ?? f.club ?? "Soccer opportunity").slice(0, 120),
      club: String(f.club ?? "").slice(0, 100),
      age_group: f.age_group ? String(f.age_group).slice(0, 60) : undefined,
      when: f.when ? String(f.when).slice(0, 80) : undefined,
      where: f.where ? String(f.where).slice(0, 100) : undefined,
      summary: String(f.summary ?? "").slice(0, 300),
      url: f.url,
      domain,
      source: social !== "other" ? social : f.source === "league site" ? "league site" : f.source === "club site" ? "club site" : "other",
    });
  }
  const out: FindResult = {
    finds,
    town: p.town,
    searched_at: new Date().toISOString(),
    note: finds.length ? undefined : "We didn't find anything posted online for this search. Try a nearby town or a wider age range.",
  };
  await finishRun(admin, runId, user.id, out, searches);
  return NextResponse.json(out);
}
