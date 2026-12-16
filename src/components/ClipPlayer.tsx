"use client";

import { useEffect, useRef, useState } from "react";
import { lookById, type ClipEdits } from "@/lib/edits";

/** Overlays that make up a "look" plus the text label. Shared by the player and editor thumbnails. */
export function LookLayers({ edits, labelBottomOffset = 18 }: { edits: ClipEdits; labelBottomOffset?: number }) {
  const look = lookById(edits.look);
  const posClass = edits.labelPos === "top" ? "top-[8%]" : edits.labelPos === "center" ? "top-1/2 -translate-y-1/2" : "";
  return (
    <>
      {look.tint && <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: look.tint.color, opacity: look.tint.opacity }} />}
      {look.haze ? <div aria-hidden className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: look.haze }} /> : null}
      {look.vignette ? (
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,${look.vignette}) 100%)` }} />
      ) : null}
      {edits.labelText && (
        <div className={`pointer-events-none absolute inset-x-0 flex justify-center px-4 ${posClass}`} style={edits.labelPos === "bottom" ? { bottom: labelBottomOffset } : undefined}>
          <span className="-rotate-2 rounded-lg bg-white px-3 py-1 font-display text-[clamp(22px,7cqw,40px)] font-extrabold leading-none text-ink shadow-[0_4px_0_rgba(0,0,0,0.9)]">
            {edits.labelText}
          </span>
        </div>
      )}
    </>
  );
}

/** <video> that honors trim (loops the chosen segment), slow-mo and the look. */
export default function ClipPlayer({ src, edits, className = "", controls = true, autoPlay = false, muted = false, active, warm = false, poster, preload = "metadata", onError, priority = false }: {
  src: string; edits: ClipEdits; className?: string; controls?: boolean; autoPlay?: boolean; muted?: boolean;
  /** Still frame shown before the video loads. */
  poster?: string | null;
  /** The first clip on screen: the browser starts downloading and playing it (muted) straight from the page. */
  priority?: boolean;
  preload?: "auto" | "metadata" | "none";
  /** Called when the video can't load (for example, an expired link). */
  onError?: () => void;
  /** Feed mode: when set, the parent decides play/pause (no native controls, loops). */
  active?: boolean;
  /** Feed mode: this clip is next, so start downloading it now (iPhones ignore preload). */
  warm?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  // In the feed, upright videos fill the screen like TikTok; sideways ones stay letterboxed.
  const [upright, setUpright] = useState(false);
  const look = lookById(edits.look);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const start = edits.trimStart ?? 0;
    const apply = () => {
      v.playbackRate = Number.isFinite(edits.speed) && edits.speed > 0 ? edits.speed : 1;
      if (v.currentTime < start || (edits.trimEnd != null && v.currentTime > edits.trimEnd)) v.currentTime = start;
    };
    const onTime = () => {
      if (edits.trimEnd != null && v.currentTime >= edits.trimEnd) {
        v.currentTime = start;
        if (!v.loop && !autoPlay) v.pause();
      }
    };
    const onEnded = () => { v.currentTime = start; };
    // The video may know its size before this page finished loading, so check now as well as on the event.
    const measure = () => setUpright(v.videoHeight > v.videoWidth);
    if (v.readyState >= 1) { apply(); measure(); }
    v.addEventListener("loadedmetadata", apply);
    v.addEventListener("loadedmetadata", measure);
    v.addEventListener("play", apply);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("ended", onEnded);
    return () => {
      v.removeEventListener("loadedmetadata", apply);
      v.removeEventListener("loadedmetadata", measure);
      v.removeEventListener("play", apply);
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("ended", onEnded);
    };
  }, [edits.trimStart, edits.trimEnd, edits.speed, autoPlay]);

  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
    const v = ref.current;
    if (!v || active === undefined) return;
    if (active) {
      v.muted = muted; // undo the silent warm-up below
      v.play().catch(() => {});
    } else v.pause();
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const v = ref.current;
    if (v && active) v.muted = muted;
  }, [muted, active]);

  // iPhones only download a video once it plays, so the next clip starts late. Play it silently
  // for a moment while it's still off screen, then pause: by the time you swipe, it's buffered.
  const warmed = useRef(false);
  useEffect(() => {
    const v = ref.current;
    if (!v || !warm || active || warmed.current) return;
    warmed.current = true;
    if (v.readyState >= 3) return; // already has enough
    v.muted = true;
    v.play()
      .then(() => {
        if (activeRef.current) return;
        v.pause();
        v.currentTime = edits.trimStart ?? 0;
      })
      .catch(() => {});
  }, [warm, active]); // eslint-disable-line react-hooks/exhaustive-deps

  const feed = active !== undefined;

  return (
    <div className={`relative overflow-hidden ${feed ? "bg-black" : "bg-ink"} [container-type:inline-size] ${className}`}>
      <video
        ref={ref}
        src={src}
        controls={controls && !feed}
        playsInline
        autoPlay={autoPlay || priority}
        muted={feed ? muted : muted || autoPlay}
        loop={autoPlay || feed}
        preload={priority ? "auto" : preload}
        poster={poster ?? undefined}
        onError={onError}
        className={`h-full w-full ${feed && upright ? "object-cover" : "object-contain"}`}
        style={look.brightness !== 1 ? { filter: `brightness(${look.brightness})` } : undefined}
      />
      <LookLayers edits={edits} labelBottomOffset={feed ? 150 : controls ? 64 : 18} />
      {edits.speed === 0.5 && <span className="pointer-events-none absolute left-3 top-3 z-[1] rounded-md bg-ink/70 px-2 py-0.5 text-xs font-bold text-white">Slow-mo</span>}
    </div>
  );
}
