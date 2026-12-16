import { GraduationCap, UsersRound } from "lucide-react";
import { linkParent, removeGuardianLink, requestCollegeStatus, respondGuardianLink } from "@/app/actions";
import type { Profile } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

type Link = { player_id: string; parent_id: string; other_name: string | null; status: "pending" | "accepted"; i_am: "player" | "parent" };

/** College coach application on a coach's profile page. */
export function CollegeCoachCard({ profile, msg, err }: { profile: Profile; msg?: string; err?: string }) {
  if (profile.college_verified === undefined) return null; // migration 0012 not run yet
  const applied = !!profile.college_school;
  return (
    <section id="college" className="panel space-y-3 p-5">
      <div className="flex items-center gap-2">
        <GraduationCap size={20} />
        <h2 className="text-lg font-bold">College coach</h2>
        {profile.college_verified && <span className="chip-kit">Verified · {profile.college_school} · {profile.college_division}</span>}
      </div>
      {profile.college_verified ? (
        <p className="text-sm text-ink-soft">You can message high school players directly. Their parent is always included, and NCAA dates are applied for D1 and D2.</p>
      ) : applied ? (
        <p className="notice">Thanks. We&apos;re checking {profile.college_school} ({profile.college_division}) against the staff page you sent. You&apos;ll get the badge once it&apos;s approved.</p>
      ) : (
        <p className="text-sm text-ink-soft">Coach at a college? Get verified to message high school players and their parents for recruiting.</p>
      )}
      {msg === "college" && !profile.college_verified && <p className="text-sm font-semibold">Sent for review.</p>}
      {err && <p className="notice-red">{err}</p>}
      {!profile.college_verified && (
        <form action={requestCollegeStatus} className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <label className="block"><span className="label">School</span>
            <input name="college_school" required maxLength={120} defaultValue={profile.college_school ?? ""} placeholder="e.g. Stony Brook University" className="input" /></label>
          <label className="block"><span className="label">Division</span>
            <select name="college_division" required defaultValue={profile.college_division ?? ""} className="input">
              <option value="" disabled>Pick one</option>
              {["D1", "D2", "D3", "NAIA", "JUCO"].map((d) => <option key={d}>{d}</option>)}
            </select></label>
          <label className="block sm:col-span-2"><span className="label">Your page on the school&apos;s athletics staff directory</span>
            <input name="college_staff_url" type="url" required maxLength={300} defaultValue={profile.college_staff_url ?? ""} placeholder="https://…/staff-directory/…" className="input" />
            <span className="hint block">We check this page lists you before approving.</span></label>
          <button className="btn sm:col-span-2 sm:justify-self-start">{applied ? "Update and resend" : "Apply"}</button>
        </form>
      )}
    </section>
  );
}

/** Teen: link a parent. Parent: accept or remove teens who linked them. */
export async function ParentLinkCard({ supabase, role, msg, err }: { supabase: SupabaseClient; role: "player" | "parent"; msg?: string; err?: string }) {
  const { data, error } = await supabase.rpc("my_guardian_links");
  if (error) return null; // migration 0012 not run yet
  const links = (data ?? []) as Link[];

  if (role === "player") {
    const mine = links[0];
    return (
      <section id="parent" className="panel space-y-3 p-5">
        <div className="flex items-center gap-2"><UsersRound size={20} /><h2 className="text-lg font-bold">Your parent</h2></div>
        {mine?.status === "accepted" ? (
          <>
            <p className="text-[15px]"><span className="font-bold">{mine.other_name}</span> is linked. They&apos;re included in every message with college coaches.</p>
            <form action={removeGuardianLink.bind(null, null)}><button className="btn-ghost text-sm">Remove link</button></form>
          </>
        ) : (
          <>
            <p className="text-sm text-ink-soft">College coaches can message you once a parent or guardian is linked. They&apos;re included in every chat. Your parent needs their own Pitchside account set up as a parent.</p>
            {mine?.status === "pending" && <p className="notice">Request sent. Waiting for your parent to accept it from their account.</p>}
            {msg === "linked" && !mine && <p className="notice">If that email belongs to a parent account, they&apos;ll get a request to accept. Check the spelling, or ask them to sign up as a parent first.</p>}
            {err && <p className="notice-red">{err}</p>}
            <form action={linkParent} className="flex flex-wrap gap-2">
              <input name="parent_email" type="email" required placeholder="Parent's email" className="input min-w-0 flex-1" />
              <button className="btn">{mine ? "Send again" : "Send request"}</button>
            </form>
          </>
        )}
      </section>
    );
  }

  if (!links.length) return null;
  return (
    <section id="parent" className="panel space-y-3 p-5">
      <div className="flex items-center gap-2"><UsersRound size={20} /><h2 className="text-lg font-bold">Linked teens</h2></div>
      <p className="text-sm text-ink-soft">You&apos;re included in every message between these players and college coaches, and you can reply too.</p>
      <ul className="divide-y divide-line">
        {links.map((l) => (
          <li key={l.player_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span><span className="font-bold">{l.other_name}</span>{l.status === "pending" && <span className="text-ink-soft"> wants to link you as their parent</span>}</span>
            {l.status === "pending" ? (
              <span className="flex gap-2">
                <form action={respondGuardianLink.bind(null, l.player_id, false)}><button className="btn-ghost text-sm">Decline</button></form>
                <form action={respondGuardianLink.bind(null, l.player_id, true)}><button className="btn text-sm">Accept</button></form>
              </span>
            ) : (
              <form action={removeGuardianLink.bind(null, l.player_id)}><button className="btn-ghost text-sm">Remove</button></form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
