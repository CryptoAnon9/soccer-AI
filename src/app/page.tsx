import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { fetchClips } from "@/lib/clips";
import FeedList from "@/components/FeedList";
import { FEED_PAGE } from "@/lib/constants";
import FixtureRow, { type FixtureOpening } from "@/components/FixtureRow";
import PlayerSticker from "@/components/PlayerSticker";
import { Trophy } from "lucide-react";
import { activeChallenge, endsLabel } from "@/lib/challenges";

export const dynamic = "force-dynamic";

const SAMPLE = [
  { first_name: "Ava", last_initial: "M", birth_year: 2014, gender: "girls", level: "travel", positions: ["CM", "W"], town: "Huntington", looking_for_team: true },
  { first_name: "Leo", last_initial: "D", birth_year: 2013, gender: "boys", level: "premier", positions: ["ST"], town: "Commack" },
  { first_name: "Sofia", last_initial: "K", birth_year: 2015, gender: "girls", level: "rec", positions: ["GK"], town: "Northport" },
];

function Hero() {
  return (
    <section className="grid items-center gap-10 pb-12 pt-2 lg:grid-cols-[1.1fr_1fr] lg:pb-16">
      <div className="max-w-xl">
        <h1 className="display-xl">Get seen. Find your team.</h1>
        <p className="mt-5 max-w-md text-lg text-ink-soft">
          Players share their best moments. Coaches post open roster spots and tryouts. AI helps families find a team that actually fits.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/login?mode=signup" className="btn px-6 py-3 text-base">Create a free account</Link>
          <Link href="/teams" className="btn-ghost px-6 py-3 text-base">Browse open spots</Link>
        </div>
        <p className="mt-5 text-sm text-ink-soft">Parents manage accounts for players under 13. Every clip is safety-checked before it posts.</p>
      </div>
      <div className="relative mx-auto h-[330px] w-full max-w-[460px] sm:h-[360px]" aria-hidden>
        <div className="absolute left-0 top-12 w-[46%] -rotate-[10deg]"><PlayerSticker a={SAMPLE[2]} size="sm" className="deal [animation-delay:120ms]" /></div>
        <div className="absolute right-0 top-12 w-[46%] rotate-[9deg]"><PlayerSticker a={SAMPLE[1]} size="sm" className="deal [animation-delay:240ms]" /></div>
        <div className="absolute left-1/2 top-0 w-[52%] -translate-x-1/2 -rotate-[2deg]"><PlayerSticker a={SAMPLE[0]} size="sm" className="deal [animation-delay:380ms]" /></div>
      </div>
    </section>
  );
}

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ password?: string; feed?: string }> }) {
  const { password, feed } = await searchParams;
  const following = feed === "following";
  const { supabase, user, profile } = await getSessionProfile();
  if (user && !profile) redirect("/onboarding");

  const [clips, { data: openings }, challenge] = await Promise.all([
    fetchClips(supabase, user?.id ?? null, { limit: FEED_PAGE, ...(following && user ? { followingOf: user.id } : {}) }),
    supabase
      .from("openings")
      .select("id, kind, positions, event_date, team:teams!inner(id, club_name, team_name, birth_year, gender, level, town, league)")
      .eq("is_open", true)
      .order("created_at", { ascending: false })
      .limit(5),
    activeChallenge(supabase),
  ]);
  const spots = (openings ?? []) as unknown as FixtureOpening[];

  return (
    <>
      {password === "updated" && <p className="notice mx-auto mb-6 max-w-[460px] max-md:hidden">Your password is updated.</p>}
      {!user && <Hero />}
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          {challenge && (
            <Link href={`/challenges/${challenge.id}`} className={`mx-auto flex max-w-[520px] items-center gap-4 rounded-2xl bg-ink p-4 text-white transition-transform hover:-translate-y-0.5 ${user ? "max-md:hidden" : ""}`}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-ink"><Trophy size={22} /></span>
              <span className="min-w-0"><span className="block font-display text-2xl font-extrabold leading-none">{challenge.title}</span><span className="text-sm font-semibold">This week&apos;s challenge, open until {endsLabel(challenge.ends_on)}</span></span>
            </Link>
          )}
          {/* Phone, signed in: the feed fills the screen between the header and tab bar, like TikTok.
              Phone, signed out: a full-height feed below the intro. Computer: a tall black stage. */}
          <section
            aria-label="Highlights"
            className={`feed-stage relative overflow-hidden bg-black md:h-[calc(100dvh-4rem)] md:rounded-3xl ${
              user
                ? "max-md:fixed max-md:inset-x-0 max-md:top-[var(--m-head)] max-md:bottom-[var(--m-tab)] max-md:z-10"
                : "-mx-4 h-[calc(100dvh-var(--m-head)-var(--m-tab))] md:mx-0"
            }`}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-center bg-gradient-to-b from-black/55 to-transparent px-4 pb-8 pt-3 md:bg-none md:pt-4">
              {user ? (
                <nav aria-label="Feed" className="pointer-events-auto flex gap-6 text-[15px] font-bold [text-shadow:0_1px_3px_rgba(0,0,0,0.5)]">
                  {[
                    { href: "/", label: "Latest", on: !following },
                    { href: "/?feed=following", label: "Following", on: following },
                  ].map((t) => (
                    <Link key={t.label} href={t.href} aria-current={t.on ? "page" : undefined}
                      className={`border-b-2 pb-1 transition-colors ${t.on ? "border-white text-white" : "border-transparent text-white/60 hover:text-white"}`}>
                      {t.label}
                    </Link>
                  ))}
                </nav>
              ) : (
                <h2 className="font-display text-2xl font-extrabold text-white">Latest highlights</h2>
              )}
              {user && challenge && (
                <Link href={`/challenges/${challenge.id}`} aria-label={`This week's challenge: ${challenge.title}`}
                  className="pointer-events-auto absolute left-3 top-2.5 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white backdrop-blur md:hidden">
                  <Trophy size={18} />
                </Link>
              )}
            </div>
            {clips.length === 0 ? (
              <div className="grid h-full place-items-center px-6 text-center text-white">
                <div className="max-w-[460px]">
                  <p className="display-sm">{following ? "Nothing from players you follow yet" : "No highlights yet"}</p>
                  <p className="mt-2 text-white/65">{following ? "Follow players from their profile and their new clips show up here." : "Post the first clip and it shows up here for everyone."}</p>
                  {following ? <Link href="/search" className="btn mt-5 bg-white text-ink hover:bg-white/85">Find players</Link> : <Link href={user ? "/upload" : "/login?mode=signup"} className="btn mt-5 bg-white text-ink hover:bg-white/85">Post a clip</Link>}
                </div>
              </div>
            ) : (
              <FeedList initial={clips} me={user?.id ?? null} following={following} />
            )}
          </section>
        </div>

        <aside className="hidden xl:block">
          <div className="sticky top-8 space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="display-sm">Open spots</h2>
              <Link href="/teams" className="text-sm font-semibold text-kit hover:underline">See all</Link>
            </div>
            {spots.length ? (
              <div className="panel overflow-hidden">{spots.map((o) => <FixtureRow key={o.id} o={o} compact />)}</div>
            ) : (
              <p className="text-sm text-ink-soft">No open spots posted yet.</p>
            )}
            <Link href="/match" className="block rounded-2xl bg-kit p-5 text-white transition-colors hover:bg-kit-deep">
              <p className="display-sm">Not sure where your player fits?</p>
              <p className="mt-1 text-sm text-white/85">Describe what matters to you and AI Match ranks the open spots with reasons.</p>
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
