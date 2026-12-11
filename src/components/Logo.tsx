/** Center-circle mark + condensed wordmark. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="var(--color-kit)" />
      <rect x="6" y="5" width="20" height="22" rx="2" fill="none" stroke="#fff" strokeWidth="1.8" />
      <line x1="6" y1="16" x2="26" y2="16" stroke="#fff" strokeWidth="1.8" />
      <circle cx="16" cy="16" r="4.2" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="16" cy="16" r="1.6" fill="var(--color-yellow)" />
    </svg>
  );
}

export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark size={size} />
      <span className="font-display text-[26px] font-extrabold leading-none tracking-tight text-ink">Pitchside</span>
    </span>
  );
}
