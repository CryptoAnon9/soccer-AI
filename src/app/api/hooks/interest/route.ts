import { NextResponse } from "next/server";
import { serviceClient } from "@/lib/supabase/server";
import { emailLayout, sendEmail, siteUrl } from "@/lib/email";
import { ageGroup } from "@/lib/constants";

export const runtime = "nodejs";

/**
 * Called by the database (interests_email_hook trigger) when a family sends interest
 * or a coach invites/declines. Emails the other side, if they have email alerts on.
 */
export async function POST(req: Request) {
  const secret = process.env.HOOK_SECRET?.trim();
  if (!secret || req.headers.get("x-hook-secret") !== secret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { interest_id, event } = (await req.json().catch(() => ({}))) as { interest_id?: string; event?: "new" | "status" };
  if (!interest_id || !event) return NextResponse.json({ error: "bad request" }, { status: 400 });

  const db = serviceClient();
  const { data: i } = await db
    .from("interests")
    .select(`id, status, note, coach_reply, sender_id,
      athlete:athletes(first_name, last_initial, birth_year),
      opening:openings(kind, team:teams(id, club_name, team_name, coach_id))`)
    .eq("id", interest_id)
    .maybeSingle();
  if (!i) return NextResponse.json({ ok: true, skipped: "not found" });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = i as any;
  const team = row.opening?.team;
  const player = `${row.athlete?.first_name} ${row.athlete?.last_initial}.`;
  const teamName = `${team?.club_name} ${team?.team_name}`;
  const base = siteUrl();
  const recipientId: string = event === "new" ? team?.coach_id : row.sender_id;
  if (!recipientId) return NextResponse.json({ ok: true, skipped: "no recipient" });

  const { data: pref } = await db.from("profiles").select("display_name, email_notifications, banned").eq("id", recipientId).maybeSingle();
  if (!pref || !pref.email_notifications || pref.banned) return NextResponse.json({ ok: true, skipped: "opted out" });
  const { data: u } = await db.auth.admin.getUserById(recipientId);
  const to = u?.user?.email;
  if (!to) return NextResponse.json({ ok: true, skipped: "no email" });

  const footer = "You're getting this because of activity on your Pitchside account. Turn off email alerts anytime in Settings.";
  let subject: string;
  let body: { html: string; text: string };

  if (event === "new") {
    subject = `${player} is interested in ${team?.team_name}`;
    body = emailLayout({
      heading: `New interest in ${teamName}`,
      paragraphs: [
        `${player} (${ageGroup(row.athlete?.birth_year)}) is interested in your opening.`,
        ...(row.note ? [`Their note: "${row.note}"`] : []),
        "You can now see this player's clips, including private ones. Reply with an invite or a decline from the team page.",
      ],
      button: base ? { label: "Review and reply", url: `${base}/teams/${team?.id}` } : undefined,
      footer,
    });
  } else {
    const invited = row.status === "invited";
    subject = invited ? `${teamName} invited ${player}` : `Update from ${teamName}`;
    body = emailLayout({
      heading: invited ? `${player} got an invite` : `Update from ${teamName}`,
      paragraphs: [
        invited ? `${teamName} invited ${player}. Here's what the coach said:` : `${teamName} replied to your interest for ${player}.`,
        row.coach_reply ? `"${row.coach_reply}"` : invited ? "The coach didn't add a note. Open the team page for details." : "They're not able to offer a spot right now. AI Match can help you find other fits.",
      ],
      button: base ? { label: invited ? "See the invite" : "Find other teams", url: invited ? `${base}/teams/${team?.id}` : `${base}/match` } : undefined,
      footer,
    });
  }

  const sent = await sendEmail(to, subject, body);
  return NextResponse.json({ ok: true, sent });
}
