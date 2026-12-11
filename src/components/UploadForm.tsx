"use client";

import { useMemo, useState } from "react";
import { Film, Lock, Globe } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { createPost } from "@/app/actions";

const MAX_MB = 50;

/** Grabs up to 4 evenly spaced JPEG frames (base64, no prefix) for the AI safety check. */
async function extractFrames(file: File, count = 4): Promise<string[]> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  await new Promise<void>((res, rej) => {
    video.onloadedmetadata = () => res();
    video.onerror = () => rej(new Error("Can't read this video"));
  });
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 512 / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext("2d")!;
  const frames: string[] = [];
  for (let i = 0; i < count; i++) {
    video.currentTime = (video.duration * (i + 0.5)) / count;
    await new Promise((res) => (video.onseeked = res));
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    frames.push(canvas.toDataURL("image/jpeg", 0.7).split(",")[1]);
  }
  URL.revokeObjectURL(url);
  return frames;
}

export default function UploadForm(props: { userId: string; athletes: { id: string; name: string }[]; defaultAthlete?: string }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [athleteId, setAthleteId] = useState(props.defaultAthlete ?? props.athletes[0].id);
  const [caption, setCaption] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) return setStatus(`Clips must be under ${MAX_MB} MB.`);
    setBusy(true);
    setStatus("Preparing…");
    let frames: string[];
    try {
      frames = await extractFrames(file);
    } catch {
      setBusy(false);
      return setStatus("We couldn't read that video. Try an MP4 or MOV file.");
    }
    setStatus("Uploading…");
    const ext = file.name.split(".").pop()?.toLowerCase() || "mp4";
    const path = `${props.userId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient().storage.from("clips").upload(path, file, { contentType: file.type });
    if (error) {
      setBusy(false);
      return setStatus(error.message);
    }
    setStatus("Running safety check…");
    const res = await createPost({ athleteId, videoPath: path, caption, visibility: isPrivate ? "private" : "public", frames });
    if (res.error) {
      setBusy(false);
      return setStatus(res.error);
    }
    router.push(`/athletes/${athleteId}`);
    router.refresh();
  }

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  return (
    <form onSubmit={submit} className="space-y-5">
      {props.athletes.length > 1 && (
        <label className="block">
          <span className="label">Player</span>
          <select className="input" value={athleteId} onChange={(e) => setAthleteId(e.target.value)}>
            {props.athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
      )}

      {preview ? (
        <div className="space-y-2">
          <video src={preview} controls playsInline className="aspect-[9/16] max-h-[60vh] w-full rounded-2xl bg-ink object-contain" />
          <button type="button" className="text-sm font-semibold text-kit" onClick={() => setFile(null)} disabled={busy}>Choose a different video</button>
        </div>
      ) : (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-line bg-paper px-6 py-14 text-center transition-colors hover:border-kit has-[:focus-visible]:border-kit">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-kit-wash text-kit"><Film size={28} /></span>
          <span className="font-bold">Choose a video</span>
          <span className="text-sm text-ink-soft">MP4 or MOV, up to {MAX_MB} MB</span>
          <input type="file" accept="video/mp4,video/quicktime,video/webm" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="sr-only" />
        </label>
      )}

      <label className="block">
        <span className="label">Caption</span>
        <textarea className="input" rows={2} maxLength={500} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Weak-foot finish against Massapequa" />
      </label>

      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="label">Who can see it</legend>
        {[
          { v: false, icon: Globe, title: "Public", text: "Anyone on Pitchside" },
          { v: true, icon: Lock, title: "Private", text: "You and coaches you've contacted" },
        ].map(({ v, icon: Icon, title, text }) => (
          <label key={title} className="flex cursor-pointer flex-col gap-1 rounded-2xl border-2 border-line bg-paper p-3.5 has-[:checked]:border-kit has-[:checked]:bg-kit-wash">
            <input type="radio" name="vis" className="sr-only" checked={isPrivate === v} onChange={() => setIsPrivate(v)} />
            <span className="flex items-center gap-2 font-bold"><Icon size={16} /> {title}</span>
            <span className="text-xs text-ink-soft">{text}</span>
          </label>
        ))}
      </fieldset>

      <p className="text-sm text-ink-soft">Avoid clips that show school names, home addresses or other kids&apos; faces up close.</p>
      <button className="btn w-full py-3 text-base" disabled={busy || !file}>{busy ? status ?? "Posting…" : "Post clip"}</button>
      {status && !busy && <p role="alert" className="notice-red">{status}</p>}
    </form>
  );
}
