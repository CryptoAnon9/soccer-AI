import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

// Calendar file for a tryout so families can tap "Add to calendar".
function parseTime(t: string | null): [number, number] | null {
  const m = t && /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(t.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === "pm" ? 12 : 0);
  return h < 24 && min < 60 ? [h, min] : null;
}
const esc = (s: string) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: o } = await supabase.from("openings").select("id, event_date, event_time, location, details, team:teams(club_name, team_name)").eq("id", id).maybeSingle();
  if (!o?.event_date) return new Response("Not found", { status: 404 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const team = (o as any).team;
  const d = o.event_date.replace(/-/g, "");
  const t = parseTime(o.event_time);
  const pad = (n: number) => String(n).padStart(2, "0");
  const when = t
    ? `DTSTART;TZID=America/New_York:${d}T${pad(t[0])}${pad(t[1])}00\r\nDTEND;TZID=America/New_York:${d}T${pad((t[0] + 2) % 24)}${pad(t[1])}00`
    : `DTSTART;VALUE=DATE:${d}`;
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pitchside//Tryouts//EN", "BEGIN:VEVENT",
    `UID:${o.id}@pitchside`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").split(".")[0]}Z`, when,
    `SUMMARY:${esc(`Tryout: ${team?.club_name ?? ""} ${team?.team_name ?? ""}`.trim())}`,
    o.location ? `LOCATION:${esc(o.location)}` : "",
    o.details ? `DESCRIPTION:${esc(o.details)}` : "",
    "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:Tryout tomorrow", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean).join("\r\n");
  return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="tryout.ics"` } });
}
