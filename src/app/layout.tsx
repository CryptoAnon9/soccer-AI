import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Suspense } from "react";
import { MobileBars, Sidebar } from "@/components/Nav";
import AnalyticsUser from "@/components/AnalyticsUser";
import MediaCacheSetup from "@/components/MediaCacheSetup";

export const metadata: Metadata = {
  title: "Wazza: youth soccer highlights and team finder",
  description: "Players post highlights. Coaches post open spots. Families find the right team.",
  // Opens full-screen, without Safari's address bar, when added to the home screen.
  appleWebApp: { capable: true, title: "Wazza", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <MobileBars />
        <div className="mx-auto flex max-w-[1200px]">
          <Sidebar />
          <main className="min-w-0 flex-1 px-4 pb-28 pt-5 md:px-8 md:pb-16 md:pt-8">{children}</main>
        </div>
        <Suspense fallback={null}><AnalyticsUser /></Suspense>
        <MediaCacheSetup />
      </body>
    </html>
  );
}
