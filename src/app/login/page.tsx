"use client";

import Link from "next/link";
import PasswordInput from "@/components/PasswordInput";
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

  // Supabase's error text is written for developers; say what happened and what to do.
  function friendly(message: string) {
    const m = message.toLowerCase();
    if (m.includes("invalid login")) return "That email and password don't match. Check for a typo, or tap Forgot password.";
    if (m.includes("already registered") || m.includes("already exists")) return "That email already has an account. Switch to Sign in below.";
    if (m.includes("email not confirmed")) return "Confirm your email first. Check your inbox (and spam) for the link.";
    if (m.includes("rate limit") || m.includes("too many")) return "Too many tries. Wait a minute and try again.";
    if (m.includes("password should be")) return "Pick a longer password: at least 8 characters.";
    if (m.includes("valid email") || m.includes("invalid format")) return "That email doesn't look right. Check for a typo.";
    if (m.includes("fetch") || m.includes("network")) return "Can't reach Wazza. Check your signal and try again.";
    return message;
  }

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
      if (error) setMsg(friendly(error.message));
      else if (data.session) {
        // Email confirmation is off in Supabase: they're signed in already, so carry on.
        router.push(next ?? "/onboarding");
        router.refresh();
        return;
      } else setMsg("Check your email to confirm your account.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg(friendly(error.message));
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
          <input className="input" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <PasswordInput className="input" required minLength={8} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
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
