"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Film, Gauge, Globe, Lock, Palette, Scissors, Send, Trophy, Type, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { createPost } from "@/app/actions";
import { forgetFile, pathForFile, uploadErrorMessage, uploadResumable, type UploadProgress } from "@/lib/resumableUpload";
import ClipPlayer, { LookLayers } from "@/components/ClipPlayer";
import { fmtTime, LABEL_PRESETS, LOOKS, NO_EDITS, type ClipEdits, type LabelPos } from "@/lib/edits";

const MAX_MB = 50;
const MAX_SECONDS = 60;

function loadVideo(url: string) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  return new Promise<HTMLVideoElement>((res, rej) => {
    video.onloadedmetadata = () => res(video);
    video.onerror = () => rej(new Error("Can't read this video"));
  });
}

async function grab(video: HTMLVideoElement, t: number, maxSide = 512) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  video.currentTime = Math.min(Math.max(0, t), Math.max(0, video.duration - 0.05));
  await new Promise((res) => (video.onseeked = res));
  if (!canvas.width || !canvas.height) return "";
  canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}

/** Up to 4 evenly spaced frames from the WHOLE file (base64, no prefix) for the AI safety check. */
async function extractFrames(url: string, count = 4): Promise<string[]> {
  const video = await loadVideo(url);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const data = (await grab(video, (video.duration * (i + 0.5)) / count)).split(",")[1] ?? "";
    if (data.length > 200) out.push(data);
  }
  return out;
}

type Tab = "trim" | "look" | "speed" | "label";
const TABS: { id: Tab; label: string; icon: typeof Scissors }[] = [
  { id: "trim", label: "Trim", icon: Scissors },
  { id: "look", label: "Look", icon: Palette },
  { id: "speed", label: "Speed", icon: Gauge },
  { id: "label", label: "Label", icon: Type },
];

type CoachTeam = { id: string; name: string; roster: { id: string; name: string }[] };

export default function UploadForm(props: {
  userId: string; athletes: { id: string; name: string }[]; defaultAthlete?: string;
  challenge?: { id: string; title: string } | null; enterChallenge?: boolean;
  /** Coaches post for a team: as a team clip, or sent to one player's family for approval. */
  coach?: { teams: CoachTeam[]; verified: boolean; defaultTeam?: string; defaultSendTo?: string };
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [athleteId, setAthleteId] = useState(props.defaultAthlete ?? props.athletes[0]?.id ?? "");
  const coach = props.coach;
  const [teamId, setTeamId] = useState(coach?.defaultTeam ?? coach?.teams[0]?.id ?? "");
  const team = coach?.teams.find((t) => t.id === teamId);
  const [mode, setMode] = useState<"team" | "player">(coach?.defaultSendTo ? "player" : "team");
  const [sendTo, setSendTo] = useState(coach?.defaultSendTo ?? "");
  const roster = team?.roster ?? [];
  const [caption, setCaption] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [duration, setDuration] = useState(0);
  const [thumb, setThumb] = useState<string | null>(null);
  const [edits, setEdits] = useState<ClipEdits>(NO_EDITS);
  const [tab, setTab] = useState<Tab>("trim");
  const [inChallenge, setInChallenge] = useState(!!props.enterChallenge);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  // The file that's fully uploaded (so "try again" after a failed safety check doesn't re-upload).
  const uploaded = useRef<{ file: File; path: string } | null>(null);

  // Leaving mid-upload loses the page's progress (though picking the file again resumes it).
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  const start = edits.trimStart ?? 0;
  const end = edits.trimEnd ?? duration;
  const length = Math.max(0, end - start);
  const tooLong = length > MAX_SECONDS + 0.05;
  const set = (patch: Partial<ClipEdits>) => setEdits((e) => ({ ...e, ...patch }));

  // read duration + a thumbnail for the look tiles whenever a new file is chosen
  useEffect(() => {
    if (!preview) return;
    let cancelled = false;
    loadVideo(preview)
      .then(async (v) => {
        if (cancelled) return;
        setDuration(v.duration);
        setEdits({ ...NO_EDITS, trimEnd: v.duration > MAX_SECONDS ? MAX_SECONDS : null });
        setThumb(await grab(v, Math.min(1, v.duration / 2), 240));
      })
      .catch(() => setStatus("We couldn't read that video. Try an MP4 or MOV file."));
    return () => { cancelled = true; };
  }, [preview]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !preview) return;
    if (file.size > MAX_MB * 1024 * 1024) return setStatus(`Clips must be under ${MAX_MB} MB.`);
    if (tooLong) return setStatus(`Trim your clip to ${MAX_SECONDS} seconds or less.`);
    setBusy(true);
    setStatus("Preparing…");
    let frames: string[];
    try {
      frames = await extractFrames(preview);
    } catch {
      setBusy(false);
      return setStatus("We couldn't read that video. Try an MP4 or MOV file.");
    }
    if (frames.length === 0) {
      setBusy(false);
      return setStatus("This browser couldn't read frames from that video. Try a regular (non-HDR) export, or post it from the Wazza app.");
    }
    let path: string;
    if (uploaded.current?.file === file) {
      path = uploaded.current.path;
    } else {
      setStatus("Uploading…");
      path = pathForFile(props.userId, file);
      setProgress({ percent: 0, waiting: false });
      try {
        await uploadResumable(file, path, setProgress).promise;
      } catch (err) {
        setBusy(false);
        setProgress(null);
        return setStatus(uploadErrorMessage(err));
      }
      uploaded.current = { file, path };
      setProgress(null);
    }
    if (coach && mode === "player" && !sendTo) { setBusy(false); return setStatus("Pick the player this clip is for."); }
    setStatus("Running safety check…");
    const res = await createPost(coach
      ? { athleteId: "", teamId, sendTo: mode === "player" ? sendTo : null, videoPath: path, caption, visibility: isPrivate ? "private" : "public", frames, edits }
      : { athleteId, videoPath: path, caption, visibility: isPrivate ? "private" : "public", frames, edits, challengeId: inChallenge && props.challenge ? props.challenge.id : null });
    if (res.error) {
      setBusy(false);
      // A rejected clip's file is deleted on the server, so a retry must upload it again.
      if (!/couldn't save your clip/i.test(res.error)) { uploaded.current = null; forgetFile(file); }
      return setStatus(res.error);
    }
    forgetFile(file);
    if (coach) router.push(`/teams/${teamId}?${mode === "player" ? "sent" : "posted"}=1`);
    else router.push(`/athletes/${athleteId}`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {coach && (
        <div className="space-y-3">
          {coach.teams.length > 1 && (
            <label className="block">
              <span className="label">Team</span>
              <select className="input" value={teamId} onChange={(e) => { setTeamId(e.target.value); setSendTo(""); }}>
                {coach.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          )}
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="label">Where it goes</legend>
            {([
              { v: "team", icon: Users, title: "Team clip", text: "Posted for the whole team" },
              { v: "player", icon: Send, title: "Send to a player", text: "The family approves it first" },
            ] as const).map(({ v, icon: Icon, title, text }) => (
              <label key={v} className="flex cursor-pointer flex-col gap-1 rounded-2xl border-2 border-line bg-paper p-3.5 has-[:checked]:border-kit has-[:checked]:bg-kit-wash">
                <input type="radio" name="mode" className="sr-only" checked={mode === v} onChange={() => setMode(v)} />
                <span className="flex items-center gap-2 font-bold"><Icon size={16} /> {title}</span>
                <span className="text-xs text-ink-soft">{text}</span>
              </label>
            ))}
          </fieldset>
          {mode === "player" && (roster.length ? (
            <label className="block">
              <span className="label">Player</span>
              <select className="input" value={sendTo} onChange={(e) => setSendTo(e.target.value)} required>
                <option value="">Pick a player</option>
                {roster.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <span className="hint block">Nothing is posted until their family approves. They choose public or private.</span>
            </label>
          ) : (
            <p className="notice">No players on this team yet. Share your invite link from the team page, and once families join you can send them clips.</p>
          ))}
        </div>
      )}
      {!coach && props.athletes.length > 1 && (
        <label className="block">
          <span className="label">Player</span>
          <select className="input" value={athleteId} onChange={(e) => setAthleteId(e.target.value)}>
            {props.athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
      )}

      {preview ? (
        <div className="space-y-4">
          <ClipPlayer key={preview} src={preview} edits={edits} controls={false} autoPlay className="mx-auto aspect-[9/16] max-h-[56vh] rounded-2xl" />

          {/* editor */}
          <div className="panel overflow-hidden">
            <div role="tablist" aria-label="Edit clip" className="grid grid-cols-4 border-b border-line">
              {TABS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`flex flex-col items-center gap-1 py-3 text-xs font-semibold transition-colors ${tab === id ? "bg-kit-wash text-kit" : "text-ink-soft hover:text-ink"}`}
                >
                  <Icon size={20} /> {label}
                </button>
              ))}
            </div>

            <div role="tabpanel" className="space-y-4 p-4">
              {tab === "trim" && (
                <>
                  <div className="flex items-baseline justify-between">
                    <p className="font-bold">Clip length <span className="num text-xl">{fmtTime(length)}</span></p>
                    <p className="text-sm text-ink-soft">{fmtTime(start)} to {fmtTime(end)}</p>
                  </div>
                  <label className="block">
                    <span className="label">Start</span>
                    <input type="range" min={0} max={Math.max(0, duration - 1)} step={0.1} value={start}
                      onChange={(e) => { const v = Number(e.target.value); set({ trimStart: v, trimEnd: Math.max(end, v + 1) }); }}
                      className="w-full accent-[var(--color-kit)]" />
                  </label>
                  <label className="block">
                    <span className="label">End</span>
                    <input type="range" min={1} max={duration || 1} step={0.1} value={end}
                      onChange={(e) => { const v = Number(e.target.value); set({ trimEnd: v, trimStart: Math.min(start, v - 1) }); }}
                      className="w-full accent-[var(--color-kit)]" />
                  </label>
                  {tooLong && <p className="notice">Trim it to {MAX_SECONDS} seconds or less to post.</p>}
                </>
              )}

              {tab === "look" && (
                <div className="grid grid-cols-3 gap-3">
                  {LOOKS.map((l) => (
                    <button key={l.id} type="button" onClick={() => set({ look: l.id })} aria-pressed={edits.look === l.id} className="space-y-1.5 text-center">
                      <span className={`relative block aspect-[3/4] overflow-hidden rounded-xl bg-ink ring-offset-2 ${edits.look === l.id ? "ring-3 ring-kit" : ""}`}>
                        {thumb && <img src={thumb} alt="" className="h-full w-full object-cover" style={l.brightness !== 1 ? { filter: `brightness(${l.brightness})` } : undefined} />}
                        <LookLayers edits={{ ...NO_EDITS, look: l.id }} />
                      </span>
                      <span className={`block text-xs font-semibold ${edits.look === l.id ? "text-kit" : "text-ink"}`}>{l.name}</span>
                    </button>
                  ))}
                </div>
              )}

              {tab === "speed" && (
                <div className="grid grid-cols-2 gap-3">
                  {([
                    { v: 1, title: "Normal", text: "Real-time" },
                    { v: 0.5, title: "Slow-mo", text: "Half speed, great for a finish or a save" },
                  ] as const).map((o) => (
                    <button key={o.v} type="button" onClick={() => set({ speed: o.v })} aria-pressed={edits.speed === o.v}
                      className={`rounded-2xl border-2 p-4 text-left transition-colors ${edits.speed === o.v ? "border-kit bg-kit-wash" : "border-line bg-paper"}`}>
                      <span className="block font-bold">{o.title}</span>
                      <span className="text-sm text-ink-soft">{o.text}</span>
                    </button>
                  ))}
                </div>
              )}

              {tab === "label" && (
                <>
                  <label className="block">
                    <span className="label">Text on the clip</span>
                    <input className="input" maxLength={40} value={edits.labelText ?? ""} onChange={(e) => set({ labelText: e.target.value })} placeholder="Type your own" />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {LABEL_PRESETS.map((t) => (
                      <button key={t} type="button" onClick={() => set({ labelText: t })} className={`pick ${edits.labelText === t ? "border-kit bg-kit text-white" : ""}`}>{t}</button>
                    ))}
                    {edits.labelText && <button type="button" onClick={() => set({ labelText: null })} className="pick text-ink-soft">No label</button>}
                  </div>
                  <fieldset className="flex items-center gap-2">
                    <legend className="label">Position</legend>
                    {(["top", "center", "bottom"] as LabelPos[]).map((p) => (
                      <button key={p} type="button" onClick={() => set({ labelPos: p })} aria-pressed={edits.labelPos === p}
                        className={`pick capitalize ${edits.labelPos === p ? "border-kit bg-kit text-white" : ""}`}>{p === "center" ? "Middle" : p}</button>
                    ))}
                  </fieldset>
                </>
              )}
            </div>
          </div>

          <button type="button" className="text-sm font-semibold text-kit" onClick={() => { setFile(null); setThumb(null); setEdits(NO_EDITS); }} disabled={busy}>
            Choose a different video
          </button>
        </div>
      ) : (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-line bg-paper px-6 py-14 text-center transition-colors hover:border-kit has-[:focus-visible]:border-kit">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-kit-wash text-kit"><Film size={28} /></span>
          <span className="font-bold">Choose a video</span>
          <span className="text-sm text-ink-soft">MP4 or MOV, up to {MAX_MB} MB. You can trim, add a look, slow-mo and a label next.</span>
          <input type="file" accept="video/mp4,video/quicktime,video/webm" required onChange={(e) => { setStatus(null); setFile(e.target.files?.[0] ?? null); }} className="sr-only" />
        </label>
      )}

      <label className="block">
        <span className="label">Caption</span>
        <textarea className="input" rows={2} maxLength={500} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Weak-foot finish against Massapequa" />
      </label>

      {!coach && props.challenge && (
        <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-yellow-wash p-4 text-[15px]">
          <input type="checkbox" checked={inChallenge} onChange={(e) => setInChallenge(e.target.checked)} className="h-5 w-5 accent-[var(--color-kit)]" />
          <Trophy size={18} /> <span>Enter this week&apos;s challenge: <strong>{props.challenge.title}</strong></span>
        </label>
      )}

      {!(coach && mode === "player") && <fieldset className="grid grid-cols-2 gap-2">
        <legend className="label">Who can see it</legend>
        {[
          { v: false, icon: Globe, title: "Public", text: "Anyone on Wazza" },
          { v: true, icon: Lock, title: "Private", text: coach ? "You and your team's families" : "You and coaches you've contacted" },
        ].map(({ v, icon: Icon, title, text }) => (
          <label key={title} className="flex cursor-pointer flex-col gap-1 rounded-2xl border-2 border-line bg-paper p-3.5 has-[:checked]:border-kit has-[:checked]:bg-kit-wash">
            <input type="radio" name="vis" className="sr-only" checked={isPrivate === v} onChange={() => setIsPrivate(v)} />
            <span className="flex items-center gap-2 font-bold"><Icon size={16} /> {title}</span>
            <span className="text-xs text-ink-soft">{text}</span>
          </label>
        ))}
      </fieldset>}
      {coach && mode === "team" && !coach.verified && !isPrivate && (
        <p className="text-sm text-ink-soft">Your coach account isn&apos;t verified yet, so team clips stay private to your team&apos;s families until it is.</p>
      )}

      <p className="text-sm text-ink-soft">Avoid clips that show school names, home addresses or other kids&apos; faces up close.</p>
      {progress ? (
        <div className="space-y-2" aria-live="polite">
          <div className="h-2.5 overflow-hidden rounded-full bg-field" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent} aria-label="Upload progress">
            <div className={`h-full rounded-full bg-ink transition-[width] duration-300 ${progress.waiting ? "animate-pulse" : ""}`} style={{ width: `${Math.max(3, progress.percent)}%` }} />
          </div>
          <p className="text-center text-sm font-semibold">
            {progress.waiting ? `Waiting for signal… ${progress.percent}% saved, it'll keep going` : `Uploading ${progress.percent}%`}
          </p>
          <p className="text-center text-xs text-ink-soft">Keep this page open. If the signal drops, it picks up where it left off.</p>
        </div>
      ) : (
        <button className="btn w-full py-3 text-base" disabled={busy || !file || tooLong}>{busy ? status ?? "Posting…" : coach && mode === "player" ? "Send to family" : "Post clip"}</button>
      )}
      {status && !busy && <p role="alert" className="notice-red">{status}</p>}
    </form>
  );
}
