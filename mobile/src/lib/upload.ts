import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { getThumbnailAsync } from "expo-video-thumbnails";
import type { ClipEdits } from "./edits";
import { api, supabase } from "./supabase";

export const MAX_MB = 50;
export const MAX_SECONDS = 60;

/** 4 evenly spaced still frames (base64 JPEG, 512px) for the server-side AI safety check. */
async function extractFrames(uri: string, durationMs: number): Promise<string[]> {
  const frames: string[] = [];
  for (let i = 0; i < 4; i++) {
    const time = Math.max(0, Math.floor((durationMs * (i + 0.5)) / 4));
    try {
      const thumb = await getThumbnailAsync(uri, { time, quality: 0.8 });
      const ref = await ImageManipulator.manipulate(thumb.uri).resize({ width: 512 }).renderAsync();
      const out = await ref.saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });
      if (out.base64) frames.push(out.base64);
    } catch {
      // a single bad frame is fine; the server rejects if none arrive
    }
  }
  return frames;
}

export async function uploadClip(opts: {
  userId: string; athleteId: string; uri: string; mimeType?: string | null; durationMs: number; caption: string; isPrivate: boolean; edits: ClipEdits; challengeId?: string | null;
  onStatus: (s: string) => void;
}): Promise<{ error?: string }> {
  opts.onStatus("Preparing…");
  const frames = await extractFrames(opts.uri, opts.durationMs || 4000);
  if (!frames.length) return { error: "We couldn't read that video. Try a different clip." };

  opts.onStatus("Uploading…");
  const ext = (opts.uri.split(".").pop() || "mp4").toLowerCase();
  const contentType = opts.mimeType || (ext === "mov" ? "video/quicktime" : "video/mp4");
  const path = `${opts.userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const bytes = await new File(opts.uri).arrayBuffer();
  const { error: upErr } = await supabase.storage.from("clips").upload(path, bytes, { contentType });
  if (upErr) return { error: upErr.message };

  opts.onStatus("Running safety check…");
  const res = await api<{ error?: string }>("/api/posts", {
    athleteId: opts.athleteId, videoPath: path, caption: opts.caption, visibility: opts.isPrivate ? "private" : "public", frames, edits: opts.edits, challengeId: opts.challengeId ?? null,
  });
  return res.error ? { error: res.error } : {};
}
