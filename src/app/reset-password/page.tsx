"use client";

import Link from "next/link";
import PasswordInput from "@/components/PasswordInput";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Mark } from "@/components/Logo";

export default function ResetPassword() {
  const router = useRouter();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // The reset link signs the person in (via /auth/callback) before landing here.
    createClient().auth.getUser().then(({ data }) => setReady(!!data.user));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    router.push("/?password=updated");
    router.refresh();
  }

  return (
    <div className="mx-auto mt-4 max-w-sm md:mt-12">
      <div className="mb-6 flex flex-col items-center text-center">
        <Mark size={44} />
        <h1 className="display-lg mt-4">Set a new password</h1>
      </div>
      {ready === false ? (
        <div className="panel space-y-3 p-5 text-center">
          <p className="text-[15px]">This reset link has expired or was already used. Request a new one.</p>
          <Link href="/forgot-password" className="btn">Send a new link</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="panel space-y-4 p-5">
          <label className="block">
            <span className="label">New password</span>
            <PasswordInput className="input" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <span className="hint block">At least 8 characters.</span>
          </label>
          <label className="block">
            <span className="label">Type it again</span>
            <PasswordInput className="input" required minLength={8} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
          <button className="btn w-full py-3" disabled={busy || ready === null}>{busy ? "Saving…" : "Save new password"}</button>
          {error && <p className="notice-red">{error}</p>}
        </form>
      )}
    </div>
  );
}
