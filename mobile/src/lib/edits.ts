/**
 * Clip edits are stored as instructions (non-destructive) and applied by the players.
 * Looks are built only from brightness + flat color tint + haze + vignette so they render
 * identically on the website, Android and iPhone (iOS views only support brightness filters).
 * Copy of the website's src/lib/edits.ts. Keep both in sync.
 */
export type LookId = "original" | "floodlights" | "golden" | "night" | "retro" | "spotlight";
export type Look = { id: LookId; name: string; brightness: number; tint?: { color: string; opacity: number }; haze?: number; vignette?: number };

export const LOOKS: Look[] = [
  { id: "original", name: "Original", brightness: 1 },
  { id: "floodlights", name: "Floodlights", brightness: 1.12, tint: { color: "#dfe9ff", opacity: 0.1 }, vignette: 0.35 },
  { id: "golden", name: "Golden hour", brightness: 1.05, tint: { color: "#ff9a2e", opacity: 0.2 }, vignette: 0.2 },
  { id: "night", name: "Night game", brightness: 0.88, tint: { color: "#1a3cff", opacity: 0.2 }, vignette: 0.45 },
  { id: "retro", name: "Retro", brightness: 1.04, tint: { color: "#c98a3a", opacity: 0.18 }, haze: 0.14, vignette: 0.25 },
  { id: "spotlight", name: "Spotlight", brightness: 1.02, vignette: 0.75 },
];
export const lookById = (id?: string | null) => LOOKS.find((l) => l.id === id) ?? LOOKS[0];

export const LABEL_PRESETS = ["GOAL!", "Assist", "Big save", "Skill move", "Hat trick", "Clean sheet", "Top bins", "Nutmeg"];
export type LabelPos = "top" | "center" | "bottom";

export type ClipEdits = {
  trimStart?: number | null;
  trimEnd?: number | null;
  speed: 1 | 0.5;
  look: LookId;
  labelText?: string | null;
  labelPos: LabelPos;
};
export const NO_EDITS: ClipEdits = { speed: 1, look: "original", labelPos: "bottom" };

/** Cleans untrusted input into a valid edit set. */
export function sanitizeEdits(e: Partial<ClipEdits> | null | undefined): ClipEdits {
  const num = (v: unknown) => (typeof v === "number" && isFinite(v) && v >= 0 ? Math.round(v * 10) / 10 : null);
  let trimStart = num(e?.trimStart);
  let trimEnd = num(e?.trimEnd);
  if (trimStart === 0) trimStart = null;
  if (trimStart != null && trimEnd != null && trimEnd <= trimStart) trimEnd = null;
  const label = typeof e?.labelText === "string" ? e.labelText.trim().slice(0, 40) : "";
  return {
    trimStart,
    trimEnd,
    speed: e?.speed === 0.5 ? 0.5 : 1,
    look: lookById(e?.look).id,
    labelText: label || null,
    labelPos: e?.labelPos === "top" || e?.labelPos === "center" ? e.labelPos : "bottom",
  };
}

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}.${Math.floor((s * 10) % 10)}`;
