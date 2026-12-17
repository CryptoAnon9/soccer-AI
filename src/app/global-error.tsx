"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

/** Last-resort screen if the whole app crashes; the error is reported to Sentry (when set up). */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "Helvetica, Arial, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, padding: 24, textAlign: "center" }}>
        <div>
          <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ color: "#555", margin: "0 0 20px" }}>We&apos;ve been notified. Try again, and if it keeps happening, reload the page.</p>
          <button onClick={reset} style={{ background: "#111", color: "#fff", border: 0, borderRadius: 999, padding: "12px 22px", fontWeight: 700, fontSize: 15 }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
