import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Where a person's name should go when tapped. Wazza has no personal profile pages, so a family's
 * page is their (first) player card and a coach's is their (first) team. People with neither get
 * no link. Blocked accounts' cards and teams are already hidden by the database.
 */
export async function pagesFor(supabase: SupabaseClient, userIds: (string | null | undefined)[]): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  const out = new Map<string, string>();
  if (!ids.length) return out;
  const [{ data: teams }, { data: cards }] = await Promise.all([
    supabase.from("teams").select("id, coach_id, created_at").in("coach_id", ids).order("created_at"),
    supabase.from("athletes").select("id, owner_id, created_at").in("owner_id", ids).order("created_at"),
  ]);
  for (const t of teams ?? []) if (!out.has(t.coach_id)) out.set(t.coach_id, `/teams/${t.id}`);
  for (const c of cards ?? []) if (!out.has(c.owner_id)) out.set(c.owner_id, `/athletes/${c.id}`);
  return out;
}
