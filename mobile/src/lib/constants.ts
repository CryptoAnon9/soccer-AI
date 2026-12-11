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

export const colors = {
  pitch: "#0f7a3d",
  pitchDark: "#0a5a2c",
  chalk: "#f7f8f5",
  ink: "#171717",
  muted: "#737373",
  line: "#e5e5e5",
  danger: "#b91c1c",
  amberBg: "#fffbeb",
  amberInk: "#92400e",
};
