import { MapPin } from "lucide-react";
import { ageGroup, LEVEL_LABEL } from "@/lib/constants";

export type StickerAthlete = {
  first_name: string;
  last_initial: string;
  birth_year: number;
  gender: string;
  level: string;
  positions: string[];
  town?: string | null;
  looking_for_team?: boolean;
};

const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };

/** The collectible player card. The one bold element in the design system. */
export default function PlayerSticker({ a, size = "md", className = "" }: { a: StickerAthlete; size?: "sm" | "md"; className?: string }) {
  const sm = size === "sm";
  return (
    <div className={`sticker ${className}`}>
      <div className="sticker-inner">
        <div className={`sticker-band flex items-end justify-between ${sm ? "h-24 px-4 pb-2" : "h-36 px-5 pb-3"}`}>
          <span className={`sticker-age ${sm ? "text-[64px]" : "text-[104px]"}`}>{ageGroup(a.birth_year)}</span>
          <span className="mb-1 text-right text-xs font-semibold leading-tight text-white/85">
            {LEVEL_LABEL[a.level]?.replace(/ \(.*\)/, "")}
            <br />
            <span className="num text-lg text-white">{a.birth_year}</span>
          </span>
        </div>
        <div className={sm ? "space-y-2 px-4 py-3" : "space-y-3 px-5 py-4"}>
          <p className={`font-display font-extrabold leading-none tracking-tight ${sm ? "text-[28px]" : "text-[40px]"}`}>
            {a.first_name} {a.last_initial}.
          </p>
          {a.positions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {a.positions.map((p) => (
                <span key={p} className={`num grid place-items-center rounded-md border-2 border-ink text-ink ${sm ? "h-7 min-w-9 px-1 text-sm" : "h-9 min-w-11 px-1.5 text-lg"}`}>
                  {p}
                </span>
              ))}
            </div>
          )}
          <p className="flex items-center gap-1.5 text-sm text-ink-soft">
            {a.town && (<><MapPin size={14} /> {a.town}<span aria-hidden>·</span></>)}
            {GENDER[a.gender] ?? a.gender}
          </p>
        </div>
        {a.looking_for_team && (
          <div className={`bg-yellow font-bold text-ink ${sm ? "px-4 py-1.5 text-xs" : "px-5 py-2 text-sm"}`}>Looking for a team</div>
        )}
      </div>
    </div>
  );
}
