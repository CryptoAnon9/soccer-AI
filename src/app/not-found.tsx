import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center">
      <p className="display-lg">Nothing here</p>
      <p className="text-ink-soft">This page was removed, made private, or the link is wrong.</p>
      <div className="flex gap-2">
        <Link href="/" className="btn">Go to the feed</Link>
        <Link href="/search" className="btn-ghost">Search</Link>
      </div>
    </div>
  );
}
