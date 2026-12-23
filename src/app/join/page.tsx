import Submit from "@/components/Submit";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isInviteCode } from "@/lib/teamInvite";

export const metadata: Metadata = { title: "Join your team · Wazza", robots: { index: false } };

/** For families who got a code (not a link) from their coach. */
export default async function EnterCode({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const raw = (await searchParams).code ?? "";
  const clean = raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (isInviteCode(clean)) redirect(`/join/${clean}`);
  return (
    <div className="mx-auto max-w-md space-y-5 pt-2">
      <div>
        <h1 className="display-lg">Join your team</h1>
        <p className="mt-2 text-ink-soft">Got a link from your coach? Just tap it. Got a code instead? Type it here. It&apos;s 8 letters and numbers, printed under the team&apos;s QR code.</p>
      </div>
      <form className="space-y-3">
        <label htmlFor="code" className="sr-only">Team code</label>
        <input id="code" name="code" defaultValue={raw} required autoFocus autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={12}
          placeholder="K7QM4XPA" className="input text-center font-mono text-2xl tracking-[0.3em] uppercase" />
        {raw && <p className="notice" role="alert">That doesn&apos;t look like a team code. It&apos;s 8 letters and numbers.</p>}
        <Submit className="btn w-full py-3 text-base">Continue</Submit>
      </form>
    </div>
  );
}
