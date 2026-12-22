"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Share } from "lucide-react";
import { pushPublicKey, removePushSubscription, savePushSubscription } from "@/app/actions";
import { currentSubscription, pushState, subscribe, type PushState } from "@/lib/pushClient";

const COPY: Record<PushState, string> = {
  on: "On for this device. You'll hear about messages, team updates, coach replies and new clips.",
  off: "Get a ping when your coach messages you, posts a team update, or a player you follow posts.",
  install: "",
  denied: "Notifications are blocked for Wazza on this device. Turn them on in your phone's Settings, under Notifications.",
  unsupported: "This browser can't show notifications. Try Safari or Chrome, or the Wazza app.",
};

/**
 * Turn notifications on or off for this device. variant "banner" is the slim prompt used on the
 * Activity page and after joining a team; it hides itself once on (or when it can't help).
 */
export default function PushToggle({ variant = "row" }: { variant?: "row" | "banner" }) {
  const [state, setState] = useState<PushState | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    pushState().then((s) => live && setState(s));
    // Fetch the key now: iPhones only allow the permission prompt directly from a tap.
    pushPublicKey().then((k) => live && setKey(k), () => {});
    return () => { live = false; };
  }, []);

  async function turnOn() {
    if (!key) return setError("Notifications aren't ready yet. Try again in a moment.");
    setBusy(true);
    setError(null);
    try {
      const sub = await subscribe(key);
      if (!sub) { setState(Notification.permission === "denied" ? "denied" : "off"); return; }
      const res = await savePushSubscription(JSON.parse(JSON.stringify(sub)), navigator.userAgent);
      if (res.error) { setError(res.error); await sub.unsubscribe().catch(() => {}); return; }
      setState("on");
    } catch {
      setError("Couldn't turn on notifications on this device.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    const sub = await currentSubscription();
    if (sub) {
      await removePushSubscription(sub.endpoint).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    setState("off");
    setBusy(false);
  }

  if (state === null) return null;

  if (variant === "banner") {
    if (state === "on" || state === "unsupported" || state === "denied") return null;
    return (
      <div className="panel flex items-center gap-3 p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-white">{state === "install" ? <Share size={18} /> : <Bell size={18} />}</span>
        <div className="min-w-0 flex-1">
          {state === "install" ? (
            <>
              <p className="font-bold">Get notifications on your iPhone</p>
              <p className="text-sm text-ink-soft">Tap Share, then <strong>Add to Home Screen</strong>. Open Wazza from that icon and turn them on.</p>
            </>
          ) : (
            <>
              <p className="font-bold">Turn on notifications</p>
              <p className="text-sm text-ink-soft">Know when your coach messages you or posts a team update.</p>
              {error && <p className="mt-1 text-sm font-semibold text-red-700" role="alert">{error}</p>}
            </>
          )}
        </div>
        {state === "off" && <button type="button" onClick={turnOn} disabled={busy} className="btn shrink-0">{busy ? "…" : "Turn on"}</button>}
      </div>
    );
  }

  return (
    <div className="panel flex items-center justify-between gap-4 p-4">
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-bold">{state === "on" ? <Bell size={17} /> : <BellOff size={17} />} Notifications on this device</span>
        <span className="block text-sm text-ink-soft">
          {state === "install" ? <>On iPhone: tap Share, then <strong>Add to Home Screen</strong>, and open Wazza from that icon to turn these on.</> : COPY[state]}
        </span>
        {error && <span className="mt-1 block text-sm font-semibold text-red-700" role="alert">{error}</span>}
      </span>
      {state === "on" && <button type="button" onClick={turnOff} disabled={busy} className="btn-ghost shrink-0">Turn off</button>}
      {state === "off" && <button type="button" onClick={turnOn} disabled={busy} className="btn shrink-0">{busy ? "…" : "Turn on"}</button>}
    </div>
  );
}
