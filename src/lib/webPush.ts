import "server-only";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { serviceClient } from "@/lib/supabase/server";
import { SUPPORT_EMAIL } from "@/lib/constants";

/**
 * Keys that identify Wazza to Apple's, Google's and Mozilla's push services. Taken from Vercel env
 * (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY) if set; otherwise made once and kept in the database's
 * private app_config table, so push works with no setup. Changing them signs everyone out of push.
 */
let cached: { publicKey: string; privateKey: string } | null = null;

export async function vapidKeys() {
  if (cached) return cached;
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim(), envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPub && envPriv) return (cached = { publicKey: envPub, privateKey: envPriv });
  const db = serviceClient();
  const read = async () => {
    const { data } = await db.from("app_config").select("key, value").in("key", ["vapid_public", "vapid_private"]);
    const m = new Map((data ?? []).map((r) => [r.key as string, r.value as string]));
    return m.get("vapid_public") && m.get("vapid_private") ? { publicKey: m.get("vapid_public")!, privateKey: m.get("vapid_private")! } : null;
  };
  let keys = await read();
  if (!keys) {
    const made = generateVAPIDKeys();
    // If two requests race, the first write wins and both read it back.
    await db.from("app_config").upsert([{ key: "vapid_public", value: made.publicKey }, { key: "vapid_private", value: made.privateKey }], { onConflict: "key", ignoreDuplicates: true });
    keys = await read();
  }
  if (!keys) throw new Error("Couldn't set up push keys");
  return (cached = keys);
}

/** Sends one notification to every browser this account turned push on in. Drops dead subscriptions. */
export async function pushToUser(userId: string, msg: { title: string; body: string; url: string }) {
  const db = serviceClient();
  const { data: subs } = await db.from("web_push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", userId);
  if (!subs?.length) return { sent: 0 };
  const { publicKey, privateKey } = await vapidKeys();
  const payload = JSON.stringify({ title: msg.title, body: msg.body, url: msg.url.startsWith("/") ? msg.url : "/activity" });
  let sent = 0;
  const dead: string[] = [];
  await Promise.all(subs.map(async (s) => {
    try {
      await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
        vapidDetails: { subject: `mailto:${SUPPORT_EMAIL}`, publicKey, privateKey },
        TTL: 60 * 60 * 24,
        urgency: "normal",
      });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) dead.push(s.endpoint); // unsubscribed or expired
      else console.error("web push failed", code, (e as Error).message);
    }
  }));
  if (dead.length) await db.from("web_push_subscriptions").delete().in("endpoint", dead);
  return { sent };
}
