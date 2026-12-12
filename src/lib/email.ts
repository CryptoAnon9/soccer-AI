import { APP_NAME, SUPPORT_EMAIL } from "@/lib/constants";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Simple branded email layout (inline styles for email clients). */
export function emailLayout(opts: { heading: string; paragraphs: string[]; button?: { label: string; url: string }; footer: string }) {
  const p = opts.paragraphs.map((t) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#0d1b2e">${esc(t)}</p>`).join("");
  const btn = opts.button
    ? `<a href="${esc(opts.button.url)}" style="display:inline-block;background:#2b44ff;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;font-size:15px">${esc(opts.button.label)}</a>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f2f4f7;font-family:Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f4f7;padding:28px 12px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #dde2ea;border-radius:18px">
      <tr><td style="padding:26px 26px 8px"><span style="display:inline-block;background:#2b44ff;color:#fff;font-weight:800;font-size:13px;padding:5px 10px;border-radius:8px">${APP_NAME}</span></td></tr>
      <tr><td style="padding:8px 26px 26px">
        <h1 style="margin:0 0 14px;font-size:24px;line-height:1.2;color:#0d1b2e">${esc(opts.heading)}</h1>
        ${p}${btn}
      </td></tr>
    </table>
    <p style="max-width:520px;margin:14px auto 0;font-size:12px;line-height:1.5;color:#5b6577">${esc(opts.footer)} Questions or safety concerns: ${esc(SUPPORT_EMAIL)}</p>
  </td></tr></table></body></html>`;
  const text = [opts.heading, "", ...opts.paragraphs, ...(opts.button ? ["", `${opts.button.label}: ${opts.button.url}`] : []), "", opts.footer].join("\n");
  return { html, text };
}

/** Sends through Resend. Quietly skips (returns false) if email isn't configured yet. */
export async function sendEmail(to: string, subject: string, body: { html: string; text: string }) {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!key || !from) {
    console.warn("RESEND_API_KEY / EMAIL_FROM not set: email skipped");
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, html: body.html, text: body.text }),
  });
  if (!res.ok) console.error("resend error", res.status, await res.text().catch(() => ""));
  return res.ok;
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "")).replace(/\/$/, "");
}
