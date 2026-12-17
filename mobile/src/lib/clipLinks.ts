/** Finds links to clips ("/clips/<id>") in a message, so chats can show them as cards. */
const CLIP_LINK = /(?:https?:\/\/[^\s/]+)?\/clips\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#][^\s]*)?/i;

export function clipLink(body: string): { id: string; rest: string } | null {
  const m = body.match(CLIP_LINK);
  if (!m || m.index == null) return null;
  return { id: m[1].toLowerCase(), rest: (body.slice(0, m.index) + body.slice(m.index + m[0].length)).trim() };
}

export const previewText = (b: string | null) => {
  if (!b) return "";
  const c = clipLink(b);
  return c ? (c.rest ? `Sent a clip: ${c.rest}` : "Sent a clip") : b;
};
