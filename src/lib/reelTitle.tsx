import "server-only";
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The opening card of a highlight reel, as a PNG the size of the video. */
export async function reelTitlePng(o: { width: number; height: number; name: string; line: string; subtitle?: string | null }) {
  const font = await readFile(join(process.cwd(), "assets/BigShouldersDisplay-900.woff"));
  const portrait = o.height > o.width;
  const nameSize = portrait ? (o.name.length > 12 ? 120 : 150) : (o.name.length > 14 ? 120 : 150);
  const img = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", background: "#0a0a0a", padding: portrait ? "0 64px" : "0 110px", fontFamily: "Big Shoulders" }}>
        <div style={{ display: "flex", width: 90, height: 10, background: "#fff", marginBottom: 36 }} />
        <span style={{ fontSize: nameSize, lineHeight: 0.92, color: "#fff", textTransform: "uppercase" }}>{o.name}</span>
        <span style={{ fontSize: portrait ? 50 : 46, color: "#d4d4d4", marginTop: 22, textTransform: "uppercase", letterSpacing: 1 }}>{o.line}</span>
        {o.subtitle ? <span style={{ fontSize: portrait ? 40 : 36, color: "#9a9a9a", marginTop: 16 }}>{o.subtitle}</span> : null}
        <span style={{ position: "absolute", bottom: portrait ? 70 : 48, left: portrait ? 64 : 110, fontSize: 34, color: "#6b6b6b", letterSpacing: 2 }}>HIGHLIGHTS · WAZZA</span>
      </div>
    ),
    { width: o.width, height: o.height, fonts: [{ name: "Big Shoulders", data: font, style: "normal", weight: 900 }] },
  );
  return Buffer.from(await img.arrayBuffer());
}
