import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { createProfile } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ under13?: string; terms?: string; error?: string }> }) {
  const { user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (profile) redirect("/");
  const { under13, terms, error } = await searchParams;

  return (
    <div className="card mx-auto mt-6 max-w-md space-y-4">
      <h1 className="text-xl font-bold">Set up your account</h1>
      {under13 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Players under 13 need a parent or guardian to create the account. Ask a parent to sign up as
          &quot;Parent&quot; and add you as a player.
        </p>
      )}
      {terms && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Please accept the Terms to continue.</p>}
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <form action={createProfile} className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="label">I am a…</legend>
          {[
            ["parent", "Parent / guardian", "Manage your kid's profile and clips"],
            ["player", "Player (13 or older)", "Run your own profile"],
            ["coach", "Coach / club", "Post teams, openings and tryouts"],
          ].map(([v, t, d]) => (
            <label key={v} className="flex cursor-pointer items-start gap-3 rounded-lg border border-neutral-200 p-3 has-[:checked]:border-pitch has-[:checked]:bg-green-50">
              <input type="radio" name="role" value={v} required className="mt-1" />
              <span><span className="block font-medium">{t}</span><span className="text-sm text-neutral-500">{d}</span></span>
            </label>
          ))}
        </fieldset>
        <div>
          <label className="label">Your name (shown on comments)</label>
          <input name="display_name" required maxLength={60} className="input" />
        </div>
        <div>
          <label className="label">Town</label>
          <input name="town" placeholder="e.g. Huntington" className="input" />
        </div>
        <div>
          <label className="label">Players only: your date of birth</label>
          <input name="dob" type="date" className="input" />
          <p className="mt-1 text-xs text-neutral-500">Used only to confirm you&apos;re 13+. Not stored.</p>
        </div>
        <label className="flex items-start gap-2 rounded-lg border border-neutral-200 p-3 text-sm">
          <input type="checkbox" name="accept_terms" required className="mt-1" />
          <span>
            I agree to the <a href="/terms" target="_blank" className="text-pitch underline">Terms of Use</a> and{" "}
            <a href="/privacy" target="_blank" className="text-pitch underline">Privacy Policy</a>. Pitchside has{" "}
            <strong>zero tolerance</strong> for objectionable content or abusive users. Violations get removed and the account banned.
          </span>
        </label>
        <button className="btn w-full">Continue</button>
      </form>
    </div>
  );
}
