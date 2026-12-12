import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getSessionProfile } from "@/lib/supabase/server";
import { ageGroup, athleteName, LEVEL_LABEL } from "@/lib/constants";
import { lookById } from "@/lib/edits";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Youth soccer highlight on Pitchside";

// Branded card (no video frame, so no child's face in link previews).
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await getSessionProfile();
  const { data } = await supabase
    .from("posts")
    .select("caption, label_text, look, athlete:athletes!posts_athlete_id_fkey(first_name, last_initial, birth_year, level, positions)")
    .eq("id", id)
    .maybeSingle();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const a = (data as any)?.athlete;
  const font = await readFile(join(process.cwd(), "assets/BigShouldersDisplay-900.woff"));
  const name = a ? athleteName(a) : "Pitchside";
  const age = a ? ageGroup(a.birth_year) : "";
  const look = lookById(data?.look);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#f4f4f4", padding: 48, fontFamily: "Big Shoulders" }}>
        <div style={{ display: "flex", flexDirection: "column", alignSelf: "center", width: 420, borderRadius: 28, overflow: "hidden", background: "#fff", border: "4px solid #c9d1ff" }}>
          <div style={{ display: "flex", height: 250, background: "#111111", alignItems: "flex-end", justifyContent: "space-between", padding: "0 28px 16px" }}>
            <span style={{ fontSize: 170, color: "#fff", lineHeight: 0.8 }}>{age}</span>
            <span style={{ fontSize: 34, color: "#fff" }}>{a?.birth_year ?? ""}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", padding: 28 }}>
            <span style={{ fontSize: 64, color: "#0a0a0a", lineHeight: 1 }}>{name}</span>
            <span style={{ fontSize: 30, color: "#6b6b6b", marginTop: 10 }}>{a ? (LEVEL_LABEL[a.level] ?? "").replace(/ \(.*\)/, "") : ""}{a?.positions?.length ? ` · ${a.positions.join(" / ")}` : ""}</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", marginLeft: 56, flex: 1 }}>
          {data?.label_text ? (
            <span style={{ display: "flex", alignSelf: "flex-start", background: "#0a0a0a", color: "#ffffff", fontSize: 64, padding: "6px 20px", borderRadius: 14, transform: "rotate(-2deg)", marginBottom: 28 }}>{data.label_text}</span>
          ) : null}
          <span style={{ fontSize: 76, color: "#0a0a0a", lineHeight: 0.95 }}>New highlight</span>
          <span style={{ fontSize: 36, color: "#6b6b6b", marginTop: 18 }}>{look.id !== "original" ? `${look.name} · ` : ""}Watch it on Pitchside</span>
          <div style={{ display: "flex", alignItems: "center", marginTop: 40 }}>
            <div style={{ width: 54, height: 54, borderRadius: 14, background: "#111111", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ width: 22, height: 22, borderRadius: 11, border: "4px solid #fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <div style={{ width: 8, height: 8, borderRadius: 4, background: "#ffffff" }} />
              </div>
            </div>
            <span style={{ fontSize: 44, color: "#0a0a0a", marginLeft: 14 }}>Pitchside</span>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Big Shoulders", data: font, weight: 900, style: "normal" }] },
  );
}
