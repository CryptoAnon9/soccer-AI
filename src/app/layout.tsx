import type { Metadata } from "next";
import "./globals.css";
import Nav from "@/components/Nav";

export const metadata: Metadata = {
  title: "Pitchside – youth soccer clips & team finder",
  description: "Share highlights, find a team, find players.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        <main className="mx-auto max-w-2xl px-4 pb-24 pt-4">
          {children}
          <footer className="mt-10 flex justify-center gap-4 text-xs text-neutral-500">
            <a href="/terms">Terms</a>
            <a href="/privacy">Privacy</a>
            <a href="/support">Contact & safety</a>
          </footer>
        </main>
      </body>
    </html>
  );
}
