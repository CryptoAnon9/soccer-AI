import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bookmark, Lock, Play } from "lucide-react";
import { getSessionUser } from "@/lib/supabase/server";
import { fetchClips } from "@/lib/clips";
import { ageGroup, athleteName } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Saved clips · Wazza" };

export default async function SavedPage() {
  const { supabase, user } = await getSessionUser();
  if (!user) redirect("/login");

  const { data: rows, error } = await supabase
    .from("saved_clips")
    .select("post_id")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(90);
  const order = (rows ?? []).map((r) => r.post_id as string);
  // Clips you can no longer see (made private, deleted, blocked) simply drop out.
  const clips = order.length ? await fetchClips(supabase, user.id, { postIds: order, limit: order.length }) : [];
  const byId = new Map(clips.map((c) => [c.id, c]));
  const list = order.map((id) => byId.get(id)).filter((c) => !!c);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="display-lg">Saved</h1>
        <p className="mt-1 text-ink-soft">Clips you bookmarked. Only you can see this list, and players aren&apos;t told when you save their clip.</p>
      </div>
      {error?.code === "42P01" ? (
        <p className="notice">Saved clips need a database update. Run migration 0017 in Supabase.</p>
      ) : list.length === 0 ? (
        <div className="grid place-items-center rounded-2xl border border-dashed border-line py-16 text-center">
          <Bookmark size={34} className="text-line" />
          <p className="mt-3 font-bold">Nothing saved yet</p>
          <p className="mt-1 max-w-xs text-sm text-ink-soft">Tap the bookmark on any clip to keep it here.</p>
          <Link href="/" className="btn mt-5">Watch clips</Link>
        </div>
      ) : (
        <ul className="grid grid-cols-3 gap-1 sm:gap-2">
          {list.map((c) => (
            <li key={c.id}>
              <Link href={`/clips/${c.id}`} className="group relative block aspect-[9/16] overflow-hidden rounded-lg bg-ink active:opacity-80">
                {c.poster_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.poster_url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                ) : (
                  <span className="grid h-full place-items-center text-white/40"><Play size={28} /></span>
                )}
                <span aria-hidden className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 to-transparent" />
                <span className="absolute bottom-2 left-2 right-2 truncate text-[13px] font-bold leading-tight text-white">
                  {athleteName(c.athlete)} <span className="font-semibold text-white/75">{ageGroup(c.athlete.birth_year)}</span>
                </span>
                {c.visibility === "private" && <Lock size={13} className="absolute right-2 top-2 text-white" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
