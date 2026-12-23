import Submit from "@/components/Submit";
import { redirect } from "next/navigation";
import { ClipboardList, UserRound, UsersRound } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { createProfile } from "@/app/actions";

export const dynamic = "force-dynamic";

const ROLES = [
  { value: "parent", title: "Parent or guardian", text: "Manage your kid's player card and clips", icon: UsersRound },
  { value: "player", title: "Player, 13 or older", text: "Run your own player card", icon: UserRound },
  { value: "coach", title: "Coach or club", text: "Post teams, open spots and tryouts", icon: ClipboardList },
];

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ under13?: string; terms?: string; error?: string }> }) {
  const { user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (profile) redirect("/");
  const { under13, terms, error } = await searchParams;

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="display-lg">Set up your account</h1>
      <p className="mt-2 text-ink-soft">Three quick things and you&apos;re in.</p>

      <div className="mt-5 space-y-3">
        {under13 && <p className="notice">Players under 13 need a parent or guardian to create the account. Ask a parent to sign up as a parent and add you as a player.</p>}
        {terms && <p className="notice">Accept the Terms of Use to continue.</p>}
        {error && <p className="notice-red">{error}</p>}
      </div>

      <form action={createProfile} className="group mt-6 space-y-6">
        <fieldset className="space-y-2">
          <legend className="label">I&apos;m a…</legend>
          {ROLES.map(({ value, title, text, icon: Icon }) => (
            <label key={value} className="flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-line bg-paper p-4 transition-colors has-[:checked]:border-kit has-[:checked]:bg-kit-wash has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-kit/20">
              <input type="radio" name="role" value={value} required className="sr-only" />
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-field text-ink"><Icon size={22} /></span>
              <span><span className="block font-bold">{title}</span><span className="text-sm text-ink-soft">{text}</span></span>
            </label>
          ))}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Your name</span>
            <input name="display_name" required maxLength={60} autoComplete="name" autoCapitalize="words" className="input" />
            <span className="hint block">Shown on your comments.</span>
          </label>
          <label className="block">
            <span className="label">Town</span>
            <input name="town" placeholder="Huntington" autoComplete="address-level2" autoCapitalize="words" className="input" />
          </label>
        </div>

        {/* Only players are asked their birthday, and only once they've picked Player. */}
        <label className="hidden group-has-[[value=player]:checked]:block">
          <span className="label">Date of birth</span>
          <input name="dob" type="date" className="input" />
          <span className="hint block">Only used to confirm you&apos;re 13 or older. We don&apos;t store it.</span>
        </label>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-paper p-4 text-sm">
          <input type="checkbox" name="accept_terms" required className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-kit)]" />
          <span>
            I agree to the <a href="/terms" target="_blank" className="font-semibold text-kit underline">Terms of Use</a> and{" "}
            <a href="/privacy" target="_blank" className="font-semibold text-kit underline">Privacy Policy</a>. Wazza has zero tolerance for objectionable content or abusive users. Violating content is removed and the account banned.
          </span>
        </label>

        <Submit className="btn w-full py-3 text-base">Continue</Submit>
      </form>
    </div>
  );
}
