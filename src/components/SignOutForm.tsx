"use client";

import { clearDrafts } from "@/lib/useDraft";
import { signOut } from "@/app/actions";
import { currentSubscription } from "@/lib/pushClient";

/** Sign out, and stop this device's notifications first (shared phones and iPads). */
export default function SignOutForm({ children }: { children: React.ReactNode }) {
  return (
    <form action={signOut} onSubmit={() => { clearDrafts(); currentSubscription().then((s) => s?.unsubscribe()).catch(() => {}); }}>
      {children}
    </form>
  );
}
