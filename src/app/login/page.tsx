"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/client";
import { Mark } from "@/components/Logo";

function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">(params.get("mode") === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Where to go afterwards (e.g. back to a team invite). Same-site paths only.
  const nextParam = params.get("next");
  const next = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const supabase = createClient();
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}` },
      });
      if (error) setMsg(error.message);
      else if (data.session) {
        // Email confirmation is off in Supabase: they're signed in already, so carry on.
        router.push(next ?? "/onboarding");
        router.refresh();
        return;
      } else setMsg("Check your email to confirm your account.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg(error.message);
      else {
        router.push(next ?? "/");
        router.refresh();
      }
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto mt-4 max-w-sm md:mt-12">
      <div className="mb-6 flex flex-col items-center text-center">
        <Mark size={44} />
        <h1 className="display-lg mt-4">{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
        {mode === "signup" && (
          <p className="mt-2 text-ink-soft">Parents, sign up with your own email. Players under 13 are added to a parent&apos;s account.</p>
        )}
      </div>
      <form onSubmit={submit} className="panel space-y-4 p-5">
        <label className="block">
          <span className="label">Email</span>
          <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input className="input" type="password" required minLength={8} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          {mode === "signup" && <span className="hint block">At least 8 characters.</span>}
        </label>
        {mode === "signin" && (
          <Link href="/forgot-password" className="-mt-1 block text-right text-sm font-semibold text-kit hover:underline">Forgot password?</Link>
        )}
        <button className="btn w-full py-3" disabled={busy}>{busy ? "One moment…" : mode === "signup" ? "Create account" : "Sign in"}</button>
        {msg && <p role="status" className="notice">{msg}</p>}
      </form>
      <p className="mt-5 text-center text-sm text-ink-soft">
        {mode === "signup" ? "Already have an account?" : "New to Wazza?"}{" "}
        <button className="font-semibold text-kit hover:underline" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setMsg(null); }}>
          {mode === "signup" ? "Sign in" : "Create an account"}
        </button>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
