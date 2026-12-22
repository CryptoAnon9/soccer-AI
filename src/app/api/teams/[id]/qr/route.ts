import QRCode from "qrcode";
import { getSessionUser } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/email";
import { inviteUrl } from "@/lib/teamInvite";

/** Coach only: a large PNG of the team's invite QR code, to print or post. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionUser();
  if (!user) return new Response("Sign in first", { status: 401 });
  const [{ data: code }, { data: team }] = await Promise.all([
    supabase.rpc("team_invite_code", { t: id }),
    supabase.from("teams").select("team_name").eq("id", id).maybeSingle(),
  ]);
  if (!code) return new Response("Only the team's coach can get its QR code", { status: 403 });
  const png = await QRCode.toBuffer(inviteUrl(siteUrl() || new URL(req.url).origin, code as string), { width: 1200, margin: 2, errorCorrectionLevel: "M" });
  const name = (team?.team_name ?? "team").replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, "-") || "team";
  return new Response(new Uint8Array(png), {
    headers: { "content-type": "image/png", "content-disposition": `attachment; filename="${name}-invite-QR.png"`, "cache-control": "private, no-store" },
  });
}
