/** Initial-letter avatar (no photos of people, by design). */
export default function Avatar({ name, size = 44, dark = false }: { name: string; size?: number; dark?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-bold ${dark ? "bg-ink text-white" : "bg-kit-wash text-kit-deep"}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
