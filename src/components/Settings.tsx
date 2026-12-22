import Link from "next/link";
import { Bookmark, ChevronRight, FileText, LifeBuoy, Lock, LogOut, Mail, Shield, ShieldCheck, Trophy } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { deleteMyAccount, setClipAlerts, setEmailNotifications, unblockUser, updateProfile } from "@/app/actions";
import { SUPPORT_EMAIL } from "@/lib/constants";
import SignOutForm from "@/components/SignOutForm";
import PushToggle from "@/components/PushToggle";

export default async function Settings({ userId, isAdmin, isCoach = false, askConfirm }: { userId: string; isAdmin: boolean; isCoach?: boolean; askConfirm?: boolean }) {
  const supabase = await createClient();
  // "*" so this keeps working before migration 0020 adds clip_alerts.
  const { data: me } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  const emailOn = me?.email_notifications ?? true;
  const clipAlerts = me?.clip_alerts ?? true;
  const { data: blocks } = await supabase.from("blocks").select("blocked_id, blocked:profiles!blocks_blocked_id_fkey(display_name)").eq("blocker_id", userId);

  const links = [
    ...(isAdmin ? [{ href: "/admin", label: "Moderation queue", icon: ShieldCheck }] : []),
    ...(isCoach ? [{ href: "/shortlist", label: "Your shortlist", icon: Bookmark }] : []),
    { href: "/clubs", label: "Clubs", icon: Shield },
    { href: "/challenges", label: "Weekly challenges", icon: Trophy },
    { href: "/support", label: "Contact and safety", icon: LifeBuoy },
    { href: `mailto:${SUPPORT_EMAIL}`, label: SUPPORT_EMAIL, icon: Mail },
    { href: "/terms", label: "Terms of Use", icon: FileText },
    { href: "/privacy", label: "Privacy Policy", icon: Lock },
  ];

  return (
    <section id="settings" className="space-y-4 border-t border-line pt-8">
      <h2 className="display-md">Settings</h2>

      <div className="panel overflow-hidden">
        {links.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="row flex items-center gap-3 px-4 py-3.5 text-[15px] font-semibold hover:bg-field/60">
            <Icon size={18} className="text-ink-soft" /> <span className="flex-1">{label}</span> <ChevronRight size={18} className="text-ink-soft" />
          </Link>
        ))}
      </div>

      <form action={updateProfile} className="panel grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="block"><span className="label">Your name</span><input name="display_name" defaultValue={me?.display_name ?? ""} required maxLength={60} className="input" /></label>
        <label className="block"><span className="label">Town</span><input name="town" defaultValue={me?.town ?? ""} maxLength={80} className="input" /></label>
        <button className="btn-ghost">Save</button>
      </form>

      <PushToggle />

      {"clip_alerts" in (me ?? {}) && (
        <form action={setClipAlerts.bind(null, !clipAlerts)} className="panel flex items-center justify-between gap-4 p-4">
          <span>
            <span className="block font-bold">New clip alerts</span>
            <span className="text-sm text-ink-soft">{clipAlerts ? "On: when a player you follow or a teammate posts. At most one per player every 12 hours." : "Off: no alerts about new clips."}</span>
          </span>
          <button className={clipAlerts ? "btn-ghost shrink-0" : "btn shrink-0"}>{clipAlerts ? "Turn off" : "Turn on"}</button>
        </form>
      )}

      <form action={setEmailNotifications.bind(null, !emailOn)} className="panel flex items-center justify-between gap-4 p-4">
        <span>
          <span className="block font-bold">Email alerts</span>
          <span className="text-sm text-ink-soft">{emailOn ? "On: we email you when a coach replies or a family sends interest." : "Off: you won't get emails about interest and replies."}</span>
        </span>
        <button className={emailOn ? "btn-ghost shrink-0" : "btn shrink-0"}>{emailOn ? "Turn off" : "Turn on"}</button>
      </form>

      <div className="panel p-4">
        <h3 className="font-bold">Blocked accounts</h3>
        {!blocks?.length ? (
          <p className="mt-1 text-sm text-ink-soft">You haven&apos;t blocked anyone.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {blocks.map((b: any) => (
              <li key={b.blocked_id} className="flex items-center justify-between py-2 text-[15px]">
                <span>{b.blocked?.display_name ?? "Account"}</span>
                <form action={unblockUser.bind(null, b.blocked_id)}><button className="text-sm font-semibold text-kit">Unblock</button></form>
              </li>
            ))}
          </ul>
        )}
      </div>

      <SignOutForm>
        <button className="btn-ghost w-full"><LogOut size={18} /> Sign out</button>
      </SignOutForm>

      <form action={deleteMyAccount} className="space-y-3 rounded-2xl border border-red/30 bg-paper p-4">
        <h3 className="font-bold text-red">Delete account</h3>
        <p className="text-sm">Permanently deletes your account, your player cards and every clip and comment you posted. This can&apos;t be undone.</p>
        {askConfirm && <p className="text-sm font-semibold text-red">Type DELETE to confirm.</p>}
        <div className="flex flex-wrap gap-2">
          <input name="confirm" placeholder="Type DELETE" aria-label="Type DELETE to confirm" className="input max-w-48" autoComplete="off" />
          <button className="btn-danger">Delete my account</button>
        </div>
      </form>
    </section>
  );
}
