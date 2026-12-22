import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Clapperboard, GraduationCap, Search, Shirt } from "lucide-react";
import { getSessionProfile } from "@/lib/supabase/server";
import { suggestedPlayers } from "@/lib/suggestions";
import { ageGroup } from "@/lib/constants";
import SuggestedPlayers from "@/components/SuggestedPlayers";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Welcome · Wazza" };

const GENDER_WORD: Record<string, string> = { boys: "boys", girls: "girls", coed: "coed" };

/** Right after a family makes their first player card: pick what to do first. */
export default async function Welcome() {
  const { supabase, user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  if (!profile) redirect("/onboarding");
  if (profile.role === "coach") redirect("/me");

  const { data: card } = await supabase.from("athletes").select("id, first_name, birth_year, gender").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!card) redirect("/athletes/new");
  const players = await suggestedPlayers(supabase, user.id, { nearYear: card.birth_year, limit: 8 });

  const thisYear = new Date().getFullYear();
  const teen = profile.role === "player" || thisYear - card.birth_year >= 14;
  const group = `${ageGroup(card.birth_year)} ${GENDER_WORD[card.gender] ?? ""}`.trim();
  const choices = [
    { href: `/teams?birth_year=${card.birth_year}&gender=${card.gender}`, icon: Search, title: "Find a team", text: `Tryouts, open roster spots and guest play for ${group}${profile.town ? ` near ${profile.town}` : ""}` },
    { href: "/join", icon: Shirt, title: "Join my team", text: "Got a link or code from your coach? Get on the roster and see team updates" },
    { href: "/upload", icon: Clapperboard, title: "Post a highlight", text: `Share ${profile.role === "parent" ? `${card.first_name}'s` : "your"} best goal, save or skill` },
    ...(teen ? [{ href: "/colleges", icon: GraduationCap, title: "Get recruited", text: "Browse college programs and message verified college coaches" }] : []),
  ];

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <div>
        <h1 className="display-lg">{profile.role === "parent" ? `${card.first_name} is all set` : "You're all set"}</h1>
        <p className="mt-2 text-lg text-ink-soft">What do you want to do first?</p>
      </div>

      <ul className="space-y-3">
        {choices.map(({ href, icon: Icon, title, text }) => (
          <li key={href}>
            <Link href={href} className="panel flex items-center gap-4 p-4 transition-colors hover:border-ink active:scale-[0.99] active:bg-field sm:p-5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ink text-white"><Icon size={22} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold">{title}</span>
                <span className="block text-sm text-ink-soft">{text}</span>
              </span>
              <ChevronRight size={20} className="shrink-0 text-ink-soft" />
            </Link>
          </li>
        ))}
      </ul>

      {players.length > 0 && (
        <section aria-labelledby="follow-h" className="space-y-3">
          <div>
            <h2 id="follow-h" className="display-sm">Players to follow</h2>
            <p className="text-sm text-ink-soft">Their new clips show up in your Following feed.</p>
          </div>
          <SuggestedPlayers players={players} />
        </section>
      )}

      <Link href="/" className="block text-center font-semibold text-ink-soft hover:text-ink">Just watch clips</Link>
    </div>
  );
}
