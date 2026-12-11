"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { createPost } from "@/app/actions";

const MAX_MB = 100;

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
    setStatus("Uploading…");
    const ext = file.name.split(".").pop()?.toLowerCase() || "mp4";
    const path = `${props.userId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient().storage.from("clips").upload(path, file, { contentType: file.type });
    if (error) {
      setBusy(false);
      return setStatus(error.message);
    }
    await createPost({ athleteId, videoPath: path, caption, visibility: isPrivate ? "private" : "public" });
    router.push(`/athletes/${athleteId}`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {props.athletes.length > 1 && (
        <div>
          <label className="label">Player</label>
          <select className="input" value={athleteId} onChange={(e) => setAthleteId(e.target.value)}>
            {props.athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className="label">Video (MP4 / MOV, under {MAX_MB} MB)</label>
        <input type="file" accept="video/mp4,video/quicktime,video/webm" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="input" />
        {file && <video src={URL.createObjectURL(file)} controls className="mt-2 max-h-80 w-full rounded-lg bg-black" />}
      </div>
      <div>
        <label className="label">Caption</label>
        <textarea className="input" rows={2} maxLength={500} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Weak-foot finish vs. Massapequa 🔥" />
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} className="mt-1" />
        <span>
          <strong>Private</strong>: only you, plus coaches of teams you&apos;ve sent interest to, can see it.
          Leave unchecked to post publicly.
        </span>
      </label>
      <p className="text-xs text-neutral-500">Tip: avoid clips that show school names, home addresses, or other kids&apos; faces up close.</p>
      <button className="btn w-full" disabled={busy || !file}>{busy ? "Posting…" : "Post clip"}</button>
      {status && <p className="text-sm text-neutral-600">{status}</p>}
    </form>
  );
}
