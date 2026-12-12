export const LEVELS = ["rec", "intramural", "travel", "premier", "academy"] as const;
export const LEVEL_LABEL: Record<string, string> = {
  rec: "Rec",
  intramural: "Intramural",
  travel: "Travel",
  premier: "Premier",
  academy: "Academy (ECNL / MLS NEXT / GA)",
};
export const GENDERS = ["boys", "girls", "coed"] as const;
export const POSITIONS = ["GK", "CB", "FB", "CDM", "CM", "CAM", "W", "ST"] as const;
export const OPENING_KIND_LABEL: Record<string, string> = {
  roster: "Roster spot",
  tryout: "Tryout",
  guest: "Guest player",
};

export function ageGroup(birthYear: number, today = new Date()) {
  // US Soccer seasonal year: Aug 1 – Jul 31. Season "2026-27" uses 2027 as the base year.
  const seasonEnd = today.getMonth() >= 7 ? today.getFullYear() + 1 : today.getFullYear();
  return `U${seasonEnd - birthYear}`;
}

export function athleteName(a: { first_name: string; last_initial: string }) {
  return `${a.first_name} ${a.last_initial}.`;
}

export const APP_NAME = "Pitchside";
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@pitchside.app";

export const SKILLS: Record<string, string> = {
  first_touch: "First touch", vision: "Vision", work_rate: "Work rate", leadership: "Leader", finishing: "Finishing",
  defending: "Defending", speed: "Speed", dribbling: "Dribbling", passing: "Passing", shot_stopping: "Shot stopping",
  coachable: "Coachable", teammate: "Great teammate",
};

/** Clips per page in the highlights feed (first load and each "load more"). */
export const FEED_PAGE = 8;
