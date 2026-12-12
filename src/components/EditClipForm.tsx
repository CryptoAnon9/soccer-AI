"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ClipPlayer from "@/components/ClipPlayer";
import { updatePost } from "@/app/actions";
import { LABEL_PRESETS, LOOKS, type ClipEdits, type LabelPos } from "@/lib/edits";

export default function EditClipForm({ clip }: { clip: { id: string; athleteId: string; caption: string; visibility: "public" | "private"; videoUrl: string | null; edits: ClipEdits } }) {
  const router = useRouter();
  const [caption, setCaption] = useState(clip.caption);
  const [visibility, setVisibility] = useState(clip.visibility);
  const [edits, setEdits] = useState(clip.edits);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<ClipEdits>) => setEdits((e) => ({ ...e, ...p }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await updatePost(clip.id, { caption, visibility, look: edits.look, speed: edits.speed, labelText: edits.labelText ?? null, labelPos: edits.labelPos });
    setBusy(false);
    if (res.error) return setError(res.error);
    router.push(`/athletes/${clip.athleteId}`);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-5">
      {clip.videoUrl && <ClipPlayer src={clip.videoUrl} edits={edits} controls={false} autoPlay className="mx-auto aspect-[9/16] max-h-[50vh] rounded-2xl" />}
      <label className="block"><span className="label">Caption</span><textarea className="input" rows={2} maxLength={500} value={caption} onChange={(e) => setCaption(e.target.value)} /></label>
      <fieldset><legend className="label">Look</legend>
        <div className="flex flex-wrap gap-2">{LOOKS.map((l) => <button key={l.id} type="button" onClick={() => set({ look: l.id })} className={`pick ${edits.look === l.id ? "border-kit bg-kit text-white" : ""}`}>{l.name}</button>)}</div>
      </fieldset>
      <fieldset><legend className="label">Speed</legend>
        <div className="flex gap-2">{([1, 0.5] as const).map((v) => <button key={v} type="button" onClick={() => set({ speed: v })} className={`pick ${edits.speed === v ? "border-kit bg-kit text-white" : ""}`}>{v === 1 ? "Normal" : "Slow-mo"}</button>)}</div>
      </fieldset>
      <label className="block"><span className="label">Label</span><input className="input" maxLength={40} value={edits.labelText ?? ""} onChange={(e) => set({ labelText: e.target.value })} placeholder="No label" /></label>
      <div className="flex flex-wrap gap-2">{LABEL_PRESETS.map((t) => <button key={t} type="button" onClick={() => set({ labelText: t })} className={`pick ${edits.labelText === t ? "border-kit bg-kit text-white" : ""}`}>{t}</button>)}</div>
      <div className="flex gap-2">{(["top", "center", "bottom"] as LabelPos[]).map((p) => <button key={p} type="button" onClick={() => set({ labelPos: p })} className={`pick ${edits.labelPos === p ? "border-kit bg-kit text-white" : ""}`}>{p === "center" ? "Middle" : p === "top" ? "Top" : "Bottom"}</button>)}</div>
      <fieldset><legend className="label">Who can see it</legend>
        <div className="flex gap-2">{(["public", "private"] as const).map((v) => <button key={v} type="button" onClick={() => setVisibility(v)} className={`pick ${visibility === v ? "border-kit bg-kit text-white" : ""}`}>{v === "public" ? "Public" : "Private"}</button>)}</div>
      </fieldset>
      {error && <p className="notice-red">{error}</p>}
      <button className="btn w-full py-3 text-base" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
    </form>
  );
}
