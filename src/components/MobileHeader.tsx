"use client";

import { usePathname } from "next/navigation";

/** Phone header bar. Goes black on the clip feed, like the tab bar. */
export default function MobileHeader({ children }: { children: React.ReactNode }) {
  const dark = usePathname() === "/";
  return (
    <header data-dark={dark} className="mobile-head sticky top-0 z-20 flex h-[var(--m-head)] items-center justify-between border-b border-line bg-paper/95 px-4 backdrop-blur md:hidden">
      {children}
    </header>
  );
}
