import Submit from "@/components/Submit";
import { notFound, redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { updateClub } from "@/app/actions";
import LogoUpload from "@/components/LogoUpload";

export const dynamic = "force-dynamic";

export default async function EditClub({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase, user } = await getSessionProfile();
  if (!user) redirect("/login");
  const { data: club } = await supabase.from("clubs").select("*").eq("id", id).maybeSingle();
  if (!club) notFound();
  if (club.owner_id !== user.id) redirect(`/clubs/${id}`);
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="display-lg">Edit club page</h1>
      {error && <p className="notice-red">{error}</p>}
      <LogoUpload clubId={id} current={club.logo_url} />
      <form action={updateClub.bind(null, id)} className="space-y-5">
        <label className="block"><span className="label">Club name</span><input name="name" defaultValue={club.name} required maxLength={80} className="input" /></label>
        <label className="block"><span className="label">Town</span><input name="town" defaultValue={club.town ?? ""} maxLength={80} className="input" /></label>
        <label className="block"><span className="label">Website</span><input name="website" type="url" defaultValue={club.website ?? ""} maxLength={200} className="input" /></label>
        <label className="block"><span className="label">About the club</span><textarea name="description" defaultValue={club.description ?? ""} rows={4} maxLength={2000} className="input" /></label>
        <Submit className="btn w-full py-3 text-base">Save changes</Submit>
      </form>
    </div>
  );
}
