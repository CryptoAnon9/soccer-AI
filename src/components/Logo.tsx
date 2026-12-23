/** The Wazza mark: a W with a dot above it, which reads as a player celebrating, arms up. */
export function Mark({ size = 28, inverted = false }: { size?: number; inverted?: boolean }) {
  const bg = inverted ? "#fff" : "var(--color-brand, #2b4bff)";
  const fg = inverted ? "var(--color-brand, #2b4bff)" : "#fff";
  return (
    <svg className="wz-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill={bg} />
      <path d="M6.2 11.2 L10.6 23.6 L16 15.4 L21.4 23.6 L25.8 11.2" fill="none" stroke={fg} strokeWidth="3.3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="9.2" r="2.6" fill={fg} />
    </svg>
  );
}

export default function Logo({ size = 28, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark size={size} inverted={inverted} />
      <span className={`font-display text-[28px] font-black uppercase leading-none tracking-wide ${inverted ? "text-white" : "text-ink"}`} style={{ transform: "skewX(-8deg)" }}>Wazza</span>
    </span>
  );
}
