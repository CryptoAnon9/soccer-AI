import { File, UploadType } from "expo-file-system";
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
  /** Coaches: the team (a team clip), plus sendTo for a clip the family approves first. */
  teamId?: string | null; sendTo?: string | null;
  onStatus: (s: string) => void;
}): Promise<{ error?: string }> {
  opts.onStatus("Preparing…");
  const frames = await extractFrames(opts.uri, opts.durationMs || 4000);
  if (!frames.length) return { error: "We couldn't read that video. Try a different clip." };

  opts.onStatus("Uploading…");
  const ext = (opts.uri.split(".").pop() || "mp4").toLowerCase();
  const contentType = opts.mimeType || (ext === "mov" ? "video/quicktime" : "video/mp4");
  const path = `${opts.userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const upErr = await uploadFile(opts.uri, path, contentType, (pct) => opts.onStatus(pct < 100 ? `Uploading ${pct}%` : "Uploaded"), (pct) => opts.onStatus(`Waiting for signal… ${pct}% sent, it'll keep trying`));
  if (upErr) return { error: upErr };

  opts.onStatus("Running safety check…");
  const res = await api<{ error?: string }>("/api/posts", {
    athleteId: opts.athleteId, videoPath: path, caption: opts.caption, visibility: opts.isPrivate ? "private" : "public", frames, edits: opts.edits, challengeId: opts.challengeId ?? null,
    teamId: opts.teamId ?? null, sendTo: opts.sendTo ?? null,
  });
  return res.error ? { error: res.error } : {};
}

/**
 * Uploads the video straight from the phone's storage (not through memory) in a background
 * session, so it keeps going if they switch apps or lock the phone. If the signal drops it tries
 * again, with growing gaps, for about three minutes.
 */
async function uploadFile(uri: string, path: string, contentType: string, onProgress: (pct: number) => void, onWaiting: (pct: number) => void): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return "You've been signed out. Sign in again to post.";
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL!.replace(/\/$/, "");
  const url = `${base}/storage/v1/object/clips/${path}`;
  const delays = [0, 2000, 5000, 10000, 20000, 30000, 45000, 60000];
  let pct = 0;
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt]) { onWaiting(pct); await new Promise((r) => setTimeout(r, delays[attempt])); }
    try {
      const task = new File(uri).createUploadTask(url, {
        httpMethod: "POST",
        uploadType: UploadType.BINARY_CONTENT,
        sessionType: "background",
        headers: {
          authorization: `Bearer ${token}`,
          apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
          "content-type": contentType,
          "cache-control": "max-age=3600",
          "x-upsert": "true",
        },
        onProgress: ({ bytesSent, totalBytes }) => {
          pct = totalBytes ? Math.min(99, Math.floor((bytesSent / totalBytes) * 100)) : pct;
          onProgress(pct);
        },
      });
      const res = await task.uploadAsync();
      if (res.status >= 200 && res.status < 300) { onProgress(100); return null; }
      if (res.status === 413) return "That clip is too big. Clips must be under 50 MB.";
      if (res.status === 400 || res.status === 401 || res.status === 403) return "Upload wasn't allowed. Sign out and back in, then try again.";
      // 5xx: the server hiccuped, try again
    } catch {
      // dropped connection: try again
    }
  }
  return "The upload kept dropping. Check your signal and tap Post again.";
}
