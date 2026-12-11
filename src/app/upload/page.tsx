import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import UploadForm from "@/components/UploadForm";
import { athleteName } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function UploadPage({ searchParams }: { searchParams: Promise<{ athlete?: string }> }) {
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");
  const { data: athletes } = await supabase.from("athletes").select("id, first_name, last_initial").eq("owner_id", user.id);
  if (!athletes?.length) redirect("/athletes/new");
  const { athlete } = await searchParams;

  return (
    <div className="card mx-auto mt-6 max-w-md space-y-4">
      <h1 className="text-xl font-bold">Post a highlight</h1>
      <UploadForm
        userId={user.id}
        athletes={athletes.map((a) => ({ id: a.id, name: athleteName(a) }))}
        defaultAthlete={athlete}
      />
    </div>
  );
}
