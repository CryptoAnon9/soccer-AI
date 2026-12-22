import "server-only";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegPath from "ffmpeg-static";
import { fastPathFor, posterPathFor, serviceClient } from "@/lib/supabase/server";

/**
 * The quick-start copy of a clip, saved next to the original as "<video path>.fast.mp4".
 *
 * Phones upload full-quality video (often 1080p/4K HEVC, 10-50 MB, with the index at the END of the
 * file). Before anything shows, the player has to fetch a lot of it. The copy is 720p H.264 at a
 * capped bitrate with the index at the front ("faststart"), so the first frame plays after a small
 * download, on every phone and browser. Feeds play the copy whenever it exists, and the original
 * until then, so nothing breaks while a copy is being made or if making one fails.
 */
export { fastPathFor };

/** Clips with no trim are copied up to this long; a trimmed clip is copied up to its trim end. */
const MAX_SECONDS = 180;

function run(args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error("ffmpeg not available"));
    const p = spawn(ffmpegPath, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err = (err + d).slice(-2000); });
    const t = setTimeout(() => { p.kill("SIGKILL"); reject(new Error("ffmpeg timed out")); }, timeoutMs);
    p.on("error", (e) => { clearTimeout(t); reject(e); });
    p.on("close", (code) => {
      clearTimeout(t);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}: ${err.slice(-400)}`));
    });
  });
}

/** Arguments for the quick-start copy. Exported for tests. */
export function fastArgs(input: string, output: string, until?: number | null) {
  const seconds = until && until > 0 ? Math.min(Math.ceil(until) + 1, 600) : MAX_SECONDS;
  return [
    "-hide_banner", "-loglevel", "error", "-y",
    "-i", input,
    "-t", String(seconds),
    "-map", "0:v:0", "-map", "0:a:0?",
    // Short side 720 (portrait or landscape), never upscaled; phones' rotation is applied first.
    "-vf", "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)':flags=bicubic,format=yuv420p",
    "-fpsmax", "60",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "25",
    "-maxrate", "2800k", "-bufsize", "5600k",
    "-profile:v", "high", "-level:v", "4.1",
    // A keyframe every ~2s so seeking and looping stay smooth.
    "-g", "60", "-keyint_min", "30",
    "-c:a", "aac", "-b:a", "96k", "-ac", "2",
    "-movflags", "+faststart",
    output,
  ];
}

/**
 * Makes the quick-start copy for one clip (and a preview image if the clip has none).
 * Safe to call again: it just remakes the files. Never throws.
 */
export async function makeFastVersion(videoPath: string, trimEnd?: number | null): Promise<{ ok: boolean; error?: string; before?: number; after?: number }> {
  const bucket = serviceClient().storage.from("clips");
  const dir = await mkdtemp(join(tmpdir(), "clip-"));
  try {
    const { data: original, error } = await bucket.download(videoPath);
    if (error || !original) return { ok: false, error: `download failed: ${error?.message ?? "no data"}` };
    const input = join(dir, "in");
    const output = join(dir, "out.mp4");
    await writeFile(input, Buffer.from(await original.arrayBuffer()));
    await run(fastArgs(input, output, trimEnd), 270_000);

    const { error: upErr } = await bucket.upload(fastPathFor(videoPath), await readFile(output), {
      contentType: "video/mp4",
      upsert: true,
      // The copy never changes, so phones can keep it.
      cacheControl: "31536000",
    });
    if (upErr) return { ok: false, error: `upload failed: ${upErr.message}` };

    // Clips posted before preview images existed get one now.
    const { data: hasPoster } = await bucket.createSignedUrl(posterPathFor(videoPath), 60);
    if (!hasPoster?.signedUrl) {
      const poster = join(dir, "poster.jpg");
      await run(["-hide_banner", "-loglevel", "error", "-y", "-ss", "0.3", "-i", output, "-frames:v", "1", "-q:v", "4", poster], 30_000).catch(() => {});
      const jpg = await readFile(poster).catch(() => null);
      if (jpg) await bucket.upload(posterPathFor(videoPath), jpg, { contentType: "image/jpeg", upsert: true, cacheControl: "31536000" });
    }
    return { ok: true, before: original.size, after: (await stat(output)).size };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
