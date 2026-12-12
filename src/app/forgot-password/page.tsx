"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Mark } from "@/components/Logo";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${location.origin}/auth/callback?next=/reset-password`,
    });
    setBusy(false);
    // Same message whether or not the account exists, so emails can't be probed.
    if (error && error.status === 429) setError("Too many requests. Wait a few minutes and try again.");
    else setSent(true);
  }

  return (
    <div className="mx-auto mt-4 max-w-sm md:mt-12">
      <div className="mb-6 flex flex-col items-center text-center">
        <Mark size={44} />
        <h1 className="display-lg mt-4">Reset your password</h1>
        <p className="mt-2 text-ink-soft">Enter the email you signed up with and we&apos;ll send you a link to set a new password.</p>
      </div>
      {sent ? (
        <div className="panel space-y-3 p-5 text-center">
          <p className="font-bold">Check your email</p>
          <p className="text-[15px] text-ink-soft">If there&apos;s an account for {email}, a reset link is on its way. It can take a minute, and check spam too.</p>
          <Link href="/login" className="btn-ghost">Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="panel space-y-4 p-5">
          <label className="block">
            <span className="label">Email</span>
            <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="btn w-full py-3" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
          {error && <p className="notice-red">{error}</p>}
        </form>
      )}
      <p className="mt-5 text-center text-sm text-ink-soft">
        Remembered it? <Link href="/login" className="font-semibold text-kit hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
