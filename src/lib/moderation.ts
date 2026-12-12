import Anthropic from "@anthropic-ai/sdk";

export type ModerationResult = { allowed: boolean; reason?: string };

/**
 * AI check run on every clip BEFORE it is saved (App Store Guideline 1.2: filter objectionable
 * material from being posted). `frames` are base64 JPEGs sampled from the video by the client.
 * Text is also checked by the database's blocked_terms trigger.
 */
export async function moderateClip(input: { caption: string; frames: string[] }): Promise<ModerationResult> {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn("ANTHROPIC_API_KEY missing: AI clip moderation skipped");
    return { allowed: true };
  }
  // Drop blank or broken frames (some phone videos, like iPhone HDR/HEVC, decode as empty in the browser).
  const frames = input.frames
    .slice(0, 4)
    .filter((f) => typeof f === "string" && f.length > 200 && f.length < 1_500_000 && /^[A-Za-z0-9+/=]+$/.test(f.slice(0, 200)));
  if (frames.length === 0) {
    return { allowed: false, reason: "We couldn't read this video to check it. Try exporting it as a regular (non-HDR) video, or record it again, then upload." };
  }
  // The SDK retries overloaded/rate-limited calls on its own; give it a few tries.
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!.trim(), maxRetries: 3, timeout: 45_000 });
  try {
    const msg = await anthropic.messages.create({
      model: (process.env.ANTHROPIC_MODERATION_MODEL || process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5").trim(),
      max_tokens: 200,
      system:
        "You moderate uploads to a youth soccer highlight app used by kids 6-18 and their parents. " +
        "You see still frames from a video and its caption. REJECT if any of: nudity, underwear/changing-room or bathroom settings, " +
        "sexual or suggestive content, violence/fighting/injury gore, weapons, drugs, alcohol, vaping, hate symbols or gestures, " +
        "bullying or mocking a person, visible personal info (street address, phone number, school name sign, license plate in focus), " +
        "or a caption that harasses, sexualizes, or asks to move contact off the app. " +
        "ALLOW normal sports content: games, training, skills, celebrations, team photos, kids in uniforms. Non-soccer sports are fine. " +
        'Reply with ONLY JSON: {"allowed": true} or {"allowed": false, "reason": "<short, kind explanation for a parent>"}',
      messages: [
        {
          role: "user",
          content: [
            ...frames.map((data) => ({
              type: "image" as const,
              source: { type: "base64" as const, media_type: "image/jpeg" as const, data },
            })),
            { type: "text" as const, text: `Caption: ${JSON.stringify(input.caption || "")}\nFrames provided: ${frames.length}` },
          ],
        },
      ],
    });
    const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as ModerationResult;
    return { allowed: parsed.allowed === true, reason: parsed.reason };
  } catch (e) {
    console.error("moderation error", e);
    return { allowed: false, reason: explain(e) };
  }
}

/** Turns an Anthropic error into a message that says what to fix. Clips stay blocked until the check runs. */
function explain(e: unknown): string {
  const err = e as { status?: number; message?: string; error?: { error?: { message?: string } } };
  const detail = (err.error?.error?.message || err.message || "").slice(0, 200);
  const d = detail.toLowerCase();
  if (err.status === 401 || d.includes("api key") || d.includes("x-api-key")) {
    return "The safety check can't connect: the Anthropic API key is missing or wrong. Check ANTHROPIC_API_KEY in Vercel, then redeploy.";
  }
  if (d.includes("credit") || d.includes("billing") || d.includes("balance")) {
    return "The safety check can't run: the Anthropic account is out of credit. Add credit at console.anthropic.com under Billing.";
  }
  if (d.includes("image")) {
    return "We couldn't read this video to check it. Try exporting it as a regular (non-HDR) video, or record it again, then upload.";
  }
  if (err.status === 404 || d.includes("model")) {
    return `The safety check can't run: the model name isn't available (${detail}). Check ANTHROPIC_MODEL in Vercel.`;
  }
  if (err.status === 429 || err.status === 529 || err.status === 503 || d.includes("overloaded")) {
    return "The safety check is busy right now. Wait a minute and post again.";
  }
  if (e instanceof SyntaxError) return "The safety check gave an unclear answer. Post again.";
  return `We couldn't check this clip (${err.status ?? "error"}: ${detail || "unknown"}). Try again in a minute.`;
}
