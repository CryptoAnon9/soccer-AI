import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import UploadForm from "@/components/UploadForm";
import { athleteName } from "@/lib/constants";
import { activeChallenge } from "@/lib/challenges";

export const dynamic = "force-dynamic";

export default async function UploadPage({ searchParams }: { searchParams: Promise<{ athlete?: string; challenge?: string }> }) {
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");
  const { data: athletes } = await supabase.from("athletes").select("id, first_name, last_initial").eq("owner_id", user.id);
  if (!athletes?.length) redirect("/athletes/new");
  const { athlete, challenge: wanted } = await searchParams;
  const challenge = await activeChallenge(supabase);

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="display-lg">Post a highlight</h1>
      <p className="mb-6 mt-2 text-ink-soft">Up to 60 seconds. Every clip gets an automatic safety check before it goes live.</p>
      <UploadForm
        userId={user.id}
        athletes={athletes.map((a) => ({ id: a.id, name: athleteName(a) }))}
        defaultAthlete={athlete}
        challenge={challenge ? { id: challenge.id, title: challenge.title } : null}
        enterChallenge={!!challenge && wanted === challenge.id}
      />
    </div>
  );
}
