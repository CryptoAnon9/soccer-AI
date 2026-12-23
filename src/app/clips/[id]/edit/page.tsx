import { notFound, redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { fetchClips } from "@/lib/clips";
import EditClipForm from "@/components/EditClipForm";

export const dynamic = "force-dynamic";

export default async function EditClip({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  if (!user) redirect("/login");
  const [clip] = await fetchClips(supabase, user.id, { postId: id, limit: 1 });
  if (!clip) notFound();
  // Team clips can be made private or deleted from the clip's menu; editing is for player clips.
  if (!clip.athlete || clip.athlete.owner_id !== user.id) redirect(`/clips/${id}`);
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="display-lg mb-6">Edit clip</h1>
      <EditClipForm clip={{ id: clip.id, athleteId: clip.athlete.id, caption: clip.caption ?? "", visibility: clip.visibility, videoUrl: clip.video_url, edits: clip.edits }} />
    </div>
  );
}
