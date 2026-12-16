import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Saved AI searches (migration 0014). A search is recorded as 'running' when it starts and
 * 'done' with its results when it finishes, so the person can leave and come back to it.
 * Before 0014 is run, the new columns don't exist: these helpers then fall back to the old
 * behavior (just counting runs for the daily cap) and nothing breaks.
 */

type Kind = "match" | "find";
const STALE_MS = 3 * 60 * 1000; // a 'running' search older than this didn't finish

export async function startRun(admin: SupabaseClient, userId: string, kind: Kind, request: unknown, requestKey?: string): Promise<number | null> {
  const { data, error } = await admin
    .from("match_runs")
    .insert({ user_id: userId, kind, status: "running", request, request_key: requestKey ?? null, web_searches: 0 })
    .select("id")
    .single();
  return error ? null : (data.id as number);
}

export async function finishRun(admin: SupabaseClient, id: number | null, userId: string, result: unknown, searches: number, failed = false) {
  if (id == null) {
    // before migration 0014: keep counting runs for the daily cap
    await admin.from("match_runs").insert({ user_id: userId, web_searches: searches });
    return;
  }
  await admin
    .from("match_runs")
    .update({ status: failed ? "error" : "done", result, web_searches: searches, finished_at: new Date().toISOString() })
    .eq("id", id);
}

export type SavedRun = { id: number; status: "running" | "done" | "error"; request: unknown; result: unknown; created_at: string };

/** The person's latest search of this kind from the last day (optionally for one exact search). */
export async function latestRun(admin: SupabaseClient, userId: string, kind: Kind, requestKey?: string): Promise<SavedRun | null> {
  let q = admin
    .from("match_runs")
    .select("id, status, request, result, created_at")
    .eq("user_id", userId)
    .eq("kind", kind)
    .gte("created_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString())
    .order("created_at", { ascending: false })
    .limit(1);
  if (requestKey) q = q.eq("request_key", requestKey);
  const { data, error } = await q.maybeSingle();
  if (error || !data) return null;
  const run = data as SavedRun;
  if (run.status === "running" && Date.now() - new Date(run.created_at).getTime() > STALE_MS) {
    return { ...run, status: "error", result: { error: "That search didn't finish. Try again." } };
  }
  return run;
}

/** A finished, shareable search for the same thing from the last few hours (anyone's). */
export async function sharedResult(admin: SupabaseClient, kind: Kind, requestKey: string, maxAgeHours = 6): Promise<SavedRun | null> {
  const { data, error } = await admin
    .from("match_runs")
    .select("id, status, request, result, created_at")
    .eq("kind", kind)
    .eq("request_key", requestKey)
    .eq("status", "done")
    .gte("created_at", new Date(Date.now() - maxAgeHours * 3600 * 1000).toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return error || !data ? null : (data as SavedRun);
}

/** Runs today, for the daily cap (searches answered from the shared cache don't count). */
export async function runsToday(admin: SupabaseClient, userId: string) {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from("match_runs").select("*", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", since);
  return count ?? 0;
}

/** Same URL check as AI Match: drops a trailing slash, "www." and the query. */
export function normalizeUrl(u: string) {
  try {
    const x = new URL(u);
    return (x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/$/, "")).toLowerCase();
  } catch {
    return u.toLowerCase();
  }
}
