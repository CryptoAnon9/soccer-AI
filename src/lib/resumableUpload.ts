"use client";

import { Upload } from "tus-js-client";
import { createClient } from "@/lib/supabase/client";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/env";

/**
 * Clip uploads that survive bad signal at the field: the file goes up in 6 MB pieces (Supabase's
 * required size), and if the connection drops it keeps retrying for about five minutes and picks
 * up from the last finished piece instead of starting over. Picking the same file again later
 * (even after a reload) also resumes, as long as it's within a day.
 */

// Supabase's direct storage address is faster for big files: abc.supabase.co -> abc.storage.supabase.co
function endpoint() {
  const direct = SUPABASE_URL.replace(/^https:\/\/([a-z0-9]+)\.supabase\.co$/, "https://$1.storage.supabase.co");
  return `${direct}/storage/v1/upload/resumable`;
}

const fileKey = (f: File) => `wz-upload:${f.name}:${f.size}:${f.lastModified}`;

/** The same file always uploads to the same place, so a retry (or reload) can resume it. */
export function pathForFile(userId: string, f: File) {
  const ext = f.name.split(".").pop()?.toLowerCase() || "mp4";
  try {
    const saved = localStorage.getItem(fileKey(f));
    if (saved && saved.startsWith(`${userId}/`)) return saved;
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    localStorage.setItem(fileKey(f), path);
    return path;
  } catch {
    return `${userId}/${crypto.randomUUID()}.${ext}`;
  }
}

export function forgetFile(f: File) {
  try { localStorage.removeItem(fileKey(f)); } catch { /* private mode */ }
}

export type UploadProgress = { percent: number; waiting: boolean };

export function uploadResumable(file: File, path: string, onProgress: (p: UploadProgress) => void): { promise: Promise<void>; cancel: () => void } {
  let upload: Upload | null = null;
  let waiting = false;
  let last = 0;
  const promise = (async () => {
    const { data } = await createClient().auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("You've been signed out. Sign in again to post.");
    await new Promise<void>((resolve, reject) => {
      upload = new Upload(file, {
        endpoint: endpoint(),
        // ~5 minutes of retrying with growing gaps, for a phone that drops in and out of signal.
        retryDelays: [0, 1000, 3000, 5000, 10000, 15000, 20000, 30000, 45000, 60000, 60000],
        headers: { authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY, "x-upsert": "true" },
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        chunkSize: 6 * 1024 * 1024, // Supabase requires exactly 6 MB
        metadata: { bucketName: "clips", objectName: path, contentType: file.type || "video/mp4", cacheControl: "3600" },
        onError: (e) => reject(e),
        onShouldRetry: (err, attempt) => {
          const status = (err as { originalResponse?: { getStatus(): number } }).originalResponse?.getStatus?.() ?? 0;
          // Don't retry a real refusal (too big, not allowed); do retry dropped connections and server hiccups.
          if (status === 400 || status === 401 || status === 403 || status === 413) return false;
          waiting = true;
          onProgress({ percent: last, waiting });
          return attempt < 11;
        },
        onProgress: (sent, total) => {
          last = total ? Math.min(99, Math.floor((sent / total) * 100)) : 0;
          waiting = false;
          onProgress({ percent: last, waiting });
        },
        onSuccess: () => { onProgress({ percent: 100, waiting: false }); resolve(); },
      });
      upload.findPreviousUploads().then((prev) => {
        if (prev.length) upload!.resumeFromPreviousUpload(prev[0]);
        upload!.start();
      }, () => upload!.start());
    });
  })();
  return { promise, cancel: () => { upload?.abort().catch(() => {}); } };
}

/** Plain-language reason for a failed upload. */
export function uploadErrorMessage(e: unknown) {
  const status = (e as { originalResponse?: { getStatus(): number } })?.originalResponse?.getStatus?.() ?? 0;
  if (status === 413) return "That clip is too big. Clips must be under 50 MB.";
  if (status === 401 || status === 403) return "Upload wasn't allowed. Sign out and back in, then try again.";
  if (typeof navigator !== "undefined" && !navigator.onLine) return "No connection. Your progress is saved: tap Post clip again when you have signal.";
  return "The upload kept dropping. Your progress is saved: tap Post clip again to pick up where it left off.";
}
