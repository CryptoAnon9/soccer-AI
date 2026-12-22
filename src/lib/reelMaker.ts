import "server-only";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegPath from "ffmpeg-static";
import { fastPathFor, posterPathFor, serviceClient } from "@/lib/supabase/server";
import { reelTitlePng } from "@/lib/reelTitle";
import { ageGroup, athleteName, LEVEL_LABEL } from "@/lib/constants";

const TITLE_SECONDS = 2.5;
const MAX_CLIP_SECONDS = 60;
const MAX_TOTAL_SECONDS = 180;

function ff(args: string[], timeoutMs: number): Promise<{ code: number; err: string }> {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error("ffmpeg not available"));
    const p = spawn(ffmpegPath, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err = (err + d).slice(-6000); });
    const t = setTimeout(() => { p.kill("SIGKILL"); reject(new Error("timed out")); }, timeoutMs);
    p.on("error", (e) => { clearTimeout(t); reject(e); });
    p.on("close", (code) => { clearTimeout(t); resolve({ code: code ?? 1, err }); });
  });
}

/** Duration, shown size (after phone rotation) and whether there's sound, from ffmpeg's own report. */
export async function probe(file: string) {
  const { err } = await ff(["-hide_banner", "-i", file], 30_000);
  const dur = err.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);
  const seconds = dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : 0;
  const size = err.match(/Video: .*?, (\d{2,5})x(\d{2,5})/);
  let w = size ? Number(size[1]) : 0, h = size ? Number(size[2]) : 0;
  const rot = err.match(/rotation of (-?\d+(?:\.\d+)?) degrees/);
  if (rot && Math.abs(Math.round(Number(rot[1]))) % 180 === 90) [w, h] = [h, w];
  return { seconds, width: w, height: h, audio: /Stream #.*Audio:/.test(err) };
}

export type ReelSegment = { file: string; start: number; seconds: number; audio: boolean };

/** ffmpeg arguments: title card, then each clip scaled/padded to one size at 30fps, joined. Exported for tests. */
export function reelArgs(title: string, segs: ReelSegment[], W: number, H: number, out: string) {
  const args = ["-hide_banner", "-loglevel", "error", "-y", "-loop", "1", "-framerate", "30", "-t", String(TITLE_SECONDS), "-i", title];
  segs.forEach((s) => args.push("-ss", s.start.toFixed(3), "-t", s.seconds.toFixed(3), "-i", s.file));
  const fit = `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,fps=30,format=yuv420p`;
  const parts: string[] = [`[0:v]${fit}[v0]`, `anullsrc=r=44100:cl=stereo,atrim=duration=${TITLE_SECONDS}[a0]`];
  segs.forEach((s, i) => {
    const n = i + 1;
    parts.push(`[${n}:v]${fit},setpts=PTS-STARTPTS[v${n}]`);
    parts.push(s.audio
      ? `[${n}:a]aformat=sample_rates=44100:channel_layouts=stereo,asetpts=PTS-STARTPTS,apad,atrim=duration=${s.seconds.toFixed(3)}[a${n}]`
      : `anullsrc=r=44100:cl=stereo,atrim=duration=${s.seconds.toFixed(3)}[a${n}]`);
  });
  const all = Array.from({ length: segs.length + 1 }, (_, i) => `[v${i}][a${i}]`).join("");
  parts.push(`${all}concat=n=${segs.length + 1}:v=1:a=1[v][a]`);
  args.push("-filter_complex", parts.join(";"), "-map", "[v]", "-map", "[a]",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-maxrate", "4000k", "-bufsize", "8000k",
    "-profile:v", "high", "-pix_fmt", "yuv420p", "-g", "60",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out);
  return args;
}

/** Makes one reel end to end. Records the result on the reel row; never throws. */
export async function makeReel(reelId: string): Promise<{ ok: boolean; error?: string }> {
  const db = serviceClient();
  const fail = async (msg: string) => {
    await db.from("reels").update({ status: "failed", error: msg.slice(0, 300), finished_at: new Date().toISOString() }).eq("id", reelId);
    return { ok: false, error: msg };
  };
  const { data: reel } = await db.from("reels").select("*").eq("id", reelId).maybeSingle();
  if (!reel) return { ok: false, error: "no such reel" };
  if (reel.status !== "making") return { ok: true };
  const [{ data: posts }, { data: a }] = await Promise.all([
    db.from("posts").select("id, video_path, trim_start, trim_end").in("id", reel.post_ids),
    db.from("athletes").select("*").eq("id", reel.athlete_id).maybeSingle(),
  ]);
  const byId = new Map((posts ?? []).map((p) => [p.id as string, p]));
  const ordered = (reel.post_ids as string[]).map((id) => byId.get(id)).filter(Boolean) as { video_path: string; trim_start: number | null; trim_end: number | null }[];
  if (ordered.length < 2 || !a) return fail("Some of these clips were deleted. Pick your clips again.");

  const bucket = db.storage.from("clips");
  const dir = await mkdtemp(join(tmpdir(), "reel-"));
  try {
    const segs: ReelSegment[] = [];
    let total = 0, portrait = 0;
    for (const [i, p] of ordered.entries()) {
      // The small quick-start copy is faster to work with; fall back to the original.
      let dl = await bucket.download(fastPathFor(p.video_path));
      if (dl.error || !dl.data) dl = await bucket.download(p.video_path);
      if (dl.error || !dl.data) return fail("A clip couldn't be read. Try again in a minute.");
      const file = join(dir, `c${i}`);
      await writeFile(file, Buffer.from(await dl.data.arrayBuffer()));
      const info = await probe(file);
      if (!info.seconds || !info.width) return fail("A clip couldn't be read. Try a different clip.");
      const start = Math.max(0, Math.min(p.trim_start ?? 0, info.seconds - 0.5));
      const end = Math.min(info.seconds, p.trim_end ?? info.seconds);
      const seconds = Math.max(0.5, Math.min(end - start, MAX_CLIP_SECONDS, MAX_TOTAL_SECONDS - total));
      if (MAX_TOTAL_SECONDS - total < 0.5) break;
      total += seconds;
      if (info.height >= info.width) portrait++;
      segs.push({ file, start, seconds, audio: info.audio });
    }
    // Most clips filmed upright: a vertical reel. Otherwise widescreen.
    const [W, H] = portrait * 2 >= segs.length ? [720, 1280] : [1280, 720];
    const line = [ageGroup(a.birth_year), (a.positions ?? []).join(" / "), a.grad_year ? `Class of ${a.grad_year}` : (LEVEL_LABEL[a.level] ?? "").replace(/ \(.*\)/, "")].filter(Boolean).join(" · ");
    const title = join(dir, "title.png");
    await writeFile(title, await reelTitlePng({ width: W, height: H, name: athleteName(a), line, subtitle: reel.subtitle }));
    const out = join(dir, "reel.mp4");
    const run = await ff(reelArgs(title, segs, W, H, out), 280_000);
    if (run.code !== 0) { console.error("reel ffmpeg", run.err.slice(-800)); return fail("Couldn't put the reel together. Try different clips."); }

    const path = `${reel.owner_id}/reels/${reel.id}.mp4`;
    const up = await bucket.upload(path, await readFile(out), { contentType: "video/mp4", upsert: true, cacheControl: "31536000" });
    if (up.error) return fail("Couldn't save the reel. Try again.");
    const poster = join(dir, "poster.jpg");
    await ff(["-hide_banner", "-loglevel", "error", "-y", "-ss", String(TITLE_SECONDS + 0.8), "-i", out, "-frames:v", "1", "-q:v", "4", poster], 30_000);
    const jpg = await readFile(poster).catch(() => null);
    if (jpg) await bucket.upload(posterPathFor(path), jpg, { contentType: "image/jpeg", upsert: true, cacheControl: "31536000" });

    await db.from("reels").update({ status: "ready", video_path: path, seconds: Math.round((total + TITLE_SECONDS) * 10) / 10, finished_at: new Date().toISOString() }).eq("id", reel.id);
    await db.rpc("notify", { target: reel.owner_id, actor: null, kind: "reel_ready", p_post: null, p_athlete: reel.athlete_id, p_team: null, p_body: `${athleteName(a)}'s highlight reel is ready`, push_title: null });
    await db.rpc("send_push", { target: reel.owner_id, title: "Your highlight reel is ready", body: `${athleteName(a)}'s reel is ready to watch and share`, data: { url: `/reels/${reel.id}` } });
    return { ok: true };
  } catch (e) {
    console.error("reel failed", e);
    return fail("Couldn't put the reel together. Try again.");
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
