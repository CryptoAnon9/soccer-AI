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
  const frames = input.frames.slice(0, 4).filter((f) => f.length < 1_500_000);
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!.trim() });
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
    return { allowed: false, reason: "We couldn't check this clip right now. Please try again in a minute." };
  }
}
