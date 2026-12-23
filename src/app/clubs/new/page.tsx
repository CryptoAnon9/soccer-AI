import Submit from "@/components/Submit";
import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { createClub } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function NewClub({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (profile?.role !== "coach") redirect("/clubs");
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="display-lg">Create a club page</h1>
      <p className="mt-2 text-ink-soft">You&apos;ll be the club admin. Other coaches can ask to join, and you approve them.</p>
      {error && <p className="notice-red mt-4">{error}</p>}
      <form action={createClub} className="mt-6 space-y-5">
        <label className="block"><span className="label">Club name</span><input name="name" required maxLength={80} placeholder="South Huntington Soccer Club" className="input" /></label>
        <label className="block"><span className="label">Town</span><input name="town" maxLength={80} defaultValue={profile.town ?? ""} className="input" /></label>
        <label className="block"><span className="label">Website</span><input name="website" type="url" maxLength={200} placeholder="https://" className="input" /></label>
        <label className="block"><span className="label">About the club</span><textarea name="description" rows={4} maxLength={2000} className="input" /></label>
        <Submit className="btn w-full py-3 text-base">Create club page</Submit>
      </form>
    </div>
  );
}
