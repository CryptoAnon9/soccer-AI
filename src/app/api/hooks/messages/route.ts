import { NextResponse } from "next/server";
import { serviceClient } from "@/lib/supabase/server";
import { emailLayout, sendEmail, siteUrl } from "@/lib/email";
import { APP_NAME } from "@/lib/constants";

export const runtime = "nodejs";
export const maxDuration = 60;

type Item = { conversation_id: string; user_id: string; status: "accepted" | "request" };

/**
 * Called every few minutes by the database (queue_message_emails, migration 0015) with chats that
 * have a message unread for 10+ minutes. Sends one short email per chat. The message text is never
 * included: the email only says who wrote and links to the chat.
 */
export async function POST(req: Request) {
  const secret = process.env.HOOK_SECRET?.trim();
  if (!secret || req.headers.get("x-hook-secret") !== secret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { items } = (await req.json().catch(() => ({}))) as { items?: Item[] };
  if (!Array.isArray(items) || !items.length) return NextResponse.json({ ok: true, sent: 0 });

  const db = serviceClient();
  const base = siteUrl();
  let sent = 0;

  for (const it of items.slice(0, 200)) {
    // Who wrote most recently (not the recipient), and what kind of chat it is.
    const [{ data: last }, { data: conv }, { data: me }, { data: u }] = await Promise.all([
      db.from("messages").select("sender_id, created_at").eq("conversation_id", it.conversation_id).neq("sender_id", it.user_id)
        .order("created_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("conversations").select("kind, player_id").eq("id", it.conversation_id).maybeSingle(),
      db.from("profiles").select("role, email_notifications, banned").eq("id", it.user_id).maybeSingle(),
      db.auth.admin.getUserById(it.user_id),
    ]);
    const to = u?.user?.email;
    if (!last || !me || !to || !me.email_notifications || me.banned) continue;

    const [{ data: sender }, { data: player }] = await Promise.all([
      db.from("profiles").select("*").eq("id", last.sender_id).maybeSingle(),
      conv?.kind === "recruiting" && conv.player_id ? db.from("profiles").select("display_name").eq("id", conv.player_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const name = sender?.display_name ?? "Someone";
    const who = sender?.role === "coach" && sender.college_school ? `${name} (${sender.college_school})` : name;
    const about = conv?.kind === "recruiting" && me.role === "parent" && player?.display_name ? ` about ${player.display_name}` : "";
    const isRequest = it.status === "request";

    const subject = isRequest ? `${who} wants to message you${about}` : `${who} sent you a message${about}`;
    const body = emailLayout({
      heading: isRequest ? `New message request${about}` : `New message${about}`,
      paragraphs: [
        isRequest
          ? `${who} wants to message you on ${APP_NAME}. Open it to read their message, then accept or decline (declining is private).`
          : `${who} sent you a message on ${APP_NAME}. Open the chat to read and reply.`,
        ...(conv?.kind === "recruiting" ? ["This is a recruiting chat: the player's linked parent is included and sees every message."] : []),
      ],
      button: base ? { label: isRequest ? "See the request" : "Open the chat", url: isRequest ? `${base}/messages?tab=requests` : `${base}/messages/${it.conversation_id}` } : undefined,
      footer: "We email once per chat until you open it. Turn off email alerts anytime in Settings.",
    });
    if (await sendEmail(to, subject, body)) sent++;
  }
  return NextResponse.json({ ok: true, sent });
}
