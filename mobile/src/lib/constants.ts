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
export const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || "support@pitchside.app";
export const WEB_URL = (process.env.EXPO_PUBLIC_API_URL || "").replace(/\/$/, "");

/** Matchday palette, shared with the website. */
export const colors = {
  paper: "#ffffff",
  field: "#f2f4f7",
  ink: "#0d1b2e",
  inkSoft: "#5b6577",
  line: "#dde2ea",
  kit: "#2b44ff",
  kitDeep: "#1a2fd6",
  kitWash: "#eef0ff",
  yellow: "#ffcc33",
  yellowWash: "#fff6d6",
  red: "#e63946",
  redWash: "#fdecee",
  // legacy aliases
  pitch: "#2b44ff",
  pitchDark: "#1a2fd6",
  chalk: "#f2f4f7",
  muted: "#5b6577",
  danger: "#e63946",
  amberBg: "#fff6d6",
  amberInk: "#0d1b2e",
};

export const fonts = {
  display: "BigShouldersDisplay_800ExtraBold",
  displayBlack: "BigShouldersDisplay_900Black",
  body: "Figtree_400Regular",
  medium: "Figtree_500Medium",
  semi: "Figtree_600SemiBold",
  bold: "Figtree_700Bold",
};

export const GENDER_LABEL: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };
export const shortLevel = (l: string) => (LEVEL_LABEL[l] ?? l).replace(/ \(.*\)/, "");

export const SKILLS: Record<string, string> = {
  first_touch: "First touch", vision: "Vision", work_rate: "Work rate", leadership: "Leader", finishing: "Finishing",
  defending: "Defending", speed: "Speed", dribbling: "Dribbling", passing: "Passing", shot_stopping: "Shot stopping",
  coachable: "Coachable", teammate: "Great teammate",
};
