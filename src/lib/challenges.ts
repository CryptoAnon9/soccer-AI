import type { SupabaseClient } from "@supabase/supabase-js";

export type Challenge = { id: string; title: string; description: string | null; starts_on: string; ends_on: string };

export function todayNY() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
}

export async function activeChallenge(supabase: SupabaseClient): Promise<Challenge | null> {
  const today = todayNY();
  const { data } = await supabase.from("challenges").select("id, title, description, starts_on, ends_on").lte("starts_on", today).gte("ends_on", today).order("starts_on", { ascending: false }).limit(1).maybeSingle();
  return (data as Challenge) ?? null;
}

export const endsLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
