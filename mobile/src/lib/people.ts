import { supabase } from "@/lib/supabase";

/**
 * Where a person's name should go when tapped: a family's first player card or a coach's first team.
 * Mirrors src/lib/people.ts on the website.
 */
export async function pagesFor(userIds: (string | null | undefined)[]): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  const out = new Map<string, string>();
  if (!ids.length) return out;
  const [{ data: teams }, { data: cards }] = await Promise.all([
    supabase.from("teams").select("id, coach_id, created_at").in("coach_id", ids).order("created_at"),
    supabase.from("athletes").select("id, owner_id, created_at").in("owner_id", ids).order("created_at"),
  ]);
  for (const t of teams ?? []) if (!out.has(t.coach_id)) out.set(t.coach_id, `/team/${t.id}`);
  for (const c of cards ?? []) if (!out.has(c.owner_id)) out.set(c.owner_id, `/athlete/${c.id}`);
  return out;
}
