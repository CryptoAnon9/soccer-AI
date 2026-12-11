import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { deleteMyAccount, unblockUser } from "@/app/actions";
import { SUPPORT_EMAIL } from "@/lib/constants";

export default async function Settings({ userId, isAdmin, askConfirm }: { userId: string; isAdmin: boolean; askConfirm?: boolean }) {
  const supabase = await createClient();
  const { data: blocks } = await supabase.from("blocks").select("blocked_id, blocked:profiles!blocks_blocked_id_fkey(display_name)").eq("blocker_id", userId);

  return (
    <section id="settings" className="space-y-3 pt-4">
      <h2 className="text-lg font-bold">Settings</h2>
      {isAdmin && <Link href="/admin" className="card block font-semibold text-pitch">🛡️ Moderation queue</Link>}

      <div className="card space-y-2 text-sm">
        <h3 className="font-semibold">Blocked accounts</h3>
        {!blocks?.length && <p className="text-neutral-500">You haven&apos;t blocked anyone.</p>}
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        {blocks?.map((b: any) => (
          <div key={b.blocked_id} className="flex items-center justify-between">
            <span>{b.blocked?.display_name ?? "Account"}</span>
            <form action={unblockUser.bind(null, b.blocked_id)}><button className="text-xs underline">Unblock</button></form>
          </div>
        ))}
      </div>

      <div className="card flex flex-wrap gap-4 text-sm">
        <Link href="/terms" className="underline">Terms of Use</Link>
        <Link href="/privacy" className="underline">Privacy Policy</Link>
        <Link href="/support" className="underline">Contact & safety</Link>
        <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">{SUPPORT_EMAIL}</a>
      </div>

      <form action={deleteMyAccount} className="card space-y-2 border-red-200 text-sm">
        <h3 className="font-semibold text-red-700">Delete account</h3>
        <p>Permanently deletes your account, your player cards, and every clip and comment you posted. This can&apos;t be undone.</p>
        {askConfirm && <p className="text-red-700">Type DELETE to confirm.</p>}
        <input name="confirm" placeholder="Type DELETE" className="input" autoComplete="off" />
        <button className="btn bg-red-700 hover:bg-red-800">Delete my account</button>
      </form>
    </section>
  );
}
