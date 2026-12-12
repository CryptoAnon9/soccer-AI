"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Heart, MessageCircle, MoreHorizontal, Lock, Flag, Ban, Trash2, Globe, Send, Pencil, Play, Volume2, VolumeX, Target } from "lucide-react";
import type { Clip } from "@/lib/clips";
import { ageGroup, athleteName, LEVEL_LABEL } from "@/lib/constants";
import ClipPlayer from "@/components/ClipPlayer";
import ShareButton from "@/components/ShareButton";
import { addComment, blockUser, deleteComment, deletePost, report, setPostVisibility, toggleLike } from "@/app/actions";

function compact(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}k` : String(n);
}

function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 604800) return `${Math.round(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function Menu({ items, onDark = false }: { items: { label: string; icon: typeof Flag; danger?: boolean; onClick: () => void }[]; onDark?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        className={onDark ? "inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white transition-colors hover:bg-black/55" : "icon-btn"}
        aria-label="More options" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <MoreHorizontal size={20} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-10 w-52 overflow-hidden rounded-xl border border-line bg-paper py-1 shadow-[0_16px_40px_-16px_rgba(13,27,46,0.35)]">
          {items.map(({ label, icon: Icon, danger, onClick }) => (
            <button
              key={label}
              role="menuitem"
              onClick={() => { setOpen(false); onClick(); }}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-semibold hover:bg-field ${danger ? "text-red" : "text-ink"}`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Plays only while most of the element is on screen. */
function useOnScreen<T extends Element>(enabled: boolean) {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.intersectionRatio >= 0.6), { threshold: [0, 0.6, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, [enabled]);
  return [ref, visible] as const;
}

// Sound choice carries across clips in the feed, like other video apps.
let feedMuted = true;

export default function ClipCard({ clip, me, variant = "card" }: { clip: Clip; me: string | null; variant?: "card" | "feed" }) {
  const feed = variant === "feed";
  const [stageRef, onScreen] = useOnScreen<HTMLDivElement>(feed);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(feedMuted);
  const [liked, setLiked] = useState(clip.liked_by_me);
  const [likes, setLikes] = useState(clip.like_count);
  const [popKey, setPopKey] = useState(0);
  const [comments, setComments] = useState(clip.comments);
  const [showComments, setShowComments] = useState(false);
  const [draft, setDraft] = useState("");
  const [visibility, setVisibility] = useState(clip.visibility);
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  const isOwner = me === clip.athlete.owner_id;
  const a = clip.athlete;

  if (gone) return null;

  const needLogin = () => {
    if (!me) window.location.href = "/login";
    return !me;
  };

  const ownerMenu = [
    { label: "Edit clip", icon: Pencil, onClick: () => { window.location.href = `/clips/${clip.id}/edit`; } },
    {
      label: visibility === "public" ? "Make private" : "Make public",
      icon: visibility === "public" ? Lock : Globe,
      onClick: () => {
        const next = visibility === "public" ? "private" : "public";
        setVisibility(next);
        start(() => setPostVisibility(clip.id, next));
      },
    },
    {
      label: "Delete clip", icon: Trash2, danger: true,
      onClick: () => { if (confirm("Delete this clip? This can't be undone.")) { setGone(true); start(() => deletePost(clip.id)); } },
    },
  ];
  const viewerMenu = [
    {
      label: "Report clip", icon: Flag,
      onClick: () => {
        if (needLogin()) return;
        const reason = prompt("What's wrong with this clip?");
        if (reason === null) return;
        start(() => report({ postId: clip.id }, reason));
        alert("Reported. Our team reviews every report within 24 hours.");
      },
    },
    {
      label: "Block account", icon: Ban, danger: true,
      onClick: () => {
        if (needLogin()) return;
        if (!confirm("Block this account? You won't see their players, clips or comments, and they can't interact with you.")) return;
        setGone(true);
        start(() => blockUser(a.owner_id));
      },
    },
  ];

  const like = () => {
    if (needLogin()) return;
    const next = !liked;
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    if (next) setPopKey((k) => k + 1);
    start(() => toggleLike(clip.id, next));
  };

  const commentsPanel = showComments && (
    <section className={feed ? "mt-3 space-y-3 rounded-2xl bg-white/[0.06] p-4 text-white" : "mt-3 space-y-3 border-t border-line pt-3"}>
      {comments.length === 0 && <p className={`text-sm ${feed ? "text-white/60" : "text-ink-soft"}`}>No comments yet.</p>}
      {comments.map((c) => (
        <div key={c.id} className="group flex items-start gap-2 text-sm">
          <p className="flex-1"><span className="font-bold">{c.author}</span> {c.body}</p>
          <span className={`flex shrink-0 gap-2 text-xs font-semibold opacity-70 group-hover:opacity-100 ${feed ? "text-white/60" : "text-ink-soft"}`}>
            {(me === c.user_id || isOwner) && (
              <button className="hover:text-red" onClick={() => { setComments((cs) => cs.filter((x) => x.id !== c.id)); start(() => deleteComment(c.id)); }}>Remove</button>
            )}
            {me && me !== c.user_id && (
              <>
                <button className={feed ? "hover:text-white" : "hover:text-ink"} onClick={() => {
                  const reason = prompt("What's wrong with this comment?");
                  if (reason === null) return;
                  start(() => report({ commentId: c.id }, reason));
                  alert("Reported. Our team reviews every report within 24 hours.");
                }}>Report</button>
                <button className="hover:text-red" onClick={() => {
                  if (!confirm(`Block ${c.author}?`)) return;
                  setComments((cs) => cs.filter((x) => x.user_id !== c.user_id));
                  start(() => blockUser(c.user_id));
                }}>Block</button>
              </>
            )}
          </span>
        </div>
      ))}
      {a.comments_enabled ? (
        me ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const body = draft.trim();
              if (!body) return;
              start(async () => {
                const res = await addComment(clip.id, body);
                if (res.error) return alert(res.error);
                setDraft("");
                setComments((cs) => [...cs, { id: crypto.randomUUID(), body, user_id: me, author: "You", created_at: new Date().toISOString() }]);
              });
            }}
            className="flex items-center gap-2"
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={300} placeholder="Add a comment" aria-label="Add a comment" className="input rounded-full" />
            <button className="btn h-11 w-11 shrink-0 p-0" disabled={pending || !draft.trim()} aria-label="Post comment"><Send size={18} /></button>
          </form>
        ) : (
          <Link href="/login" className={`text-sm font-semibold ${feed ? "text-white underline" : "text-kit"}`}>Sign in to comment</Link>
        )
      ) : (
        <p className={`text-xs ${feed ? "text-white/60" : "text-ink-soft"}`}>Comments are turned off for this player.</p>
      )}
    </section>
  );

  if (feed) {
    const railBtn = "group flex flex-col items-center gap-1 text-xs font-bold text-white";
    const railIcon = "grid h-12 w-12 place-items-center rounded-full bg-white/10 transition-colors group-hover:bg-white/20";
    return (
      <article className="mx-auto w-full max-w-[520px]">
        <div className="relative flex items-end justify-center gap-3">
          <div ref={stageRef} className="relative aspect-[9/16] h-[min(78vh,720px)] max-w-full overflow-hidden rounded-2xl bg-black">
            {clip.video_url ? (
              <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play video" : "Pause video"} className="absolute inset-0 block cursor-pointer">
                <ClipPlayer src={clip.video_url} edits={clip.edits} active={onScreen && !paused} muted={muted} className="h-full w-full" />
              </button>
            ) : (
              <div className="grid h-full place-items-center text-sm text-white/60">This video couldn&apos;t load. Refresh to try again.</div>
            )}
            {paused && (
              <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 grid h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/40 pl-1 text-white">
                <Play size={34} fill="currentColor" />
              </span>
            )}
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/75 to-transparent" />
            <div className="absolute right-3 top-3 flex items-center gap-2">
              {visibility === "private" && <span className="inline-flex items-center gap-1 rounded-md bg-yellow px-2 py-1 text-xs font-bold text-ink"><Lock size={12} /> Private</span>}
              <Menu items={isOwner ? ownerMenu : viewerMenu} onDark />
            </div>
            <div className="absolute bottom-4 left-4 right-20 text-white sm:right-4">
              <Link href={`/athletes/${a.id}`} className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-kit font-display text-lg font-extrabold">{ageGroup(a.birth_year)}</span>
                <span className="min-w-0 leading-tight">
                  <span className="block font-display text-2xl font-extrabold hover:underline">{athleteName(a)}</span>
                  <span className="block truncate text-sm text-white/85">
                    {LEVEL_LABEL[a.level]?.replace(/ \(.*\)/, "")}{a.positions.length ? `, ${a.positions.slice(0, 2).join("/")}` : ""} · {timeAgo(clip.created_at)}
                  </span>
                </span>
              </Link>
              {clip.caption && <p className="mt-2 line-clamp-3 text-[15px] leading-snug">{clip.caption}</p>}
              {a.looking_for_team && (
                <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-yellow px-3 py-1 text-xs font-bold text-ink"><Target size={14} /> Looking for a team</span>
              )}
            </div>
          </div>

          <div className="absolute bottom-24 right-2 flex shrink-0 flex-col items-center gap-4 sm:static sm:pb-2">
            <button onClick={like} aria-pressed={liked} aria-label={liked ? "Unlike" : "Like"} className={railBtn}>
              <span className={railIcon}><Heart key={popKey} size={24} className={liked ? "pop fill-red text-red" : ""} /></span>
              <span className="num text-sm">{compact(likes)}</span>
            </button>
            <button onClick={() => setShowComments((v) => !v)} aria-expanded={showComments} aria-label="Comments" className={railBtn}>
              <span className={railIcon}><MessageCircle size={24} /></span>
              <span className="num text-sm">{compact(comments.length)}</span>
            </button>
            {visibility === "public" && (
              <ShareButton variant="rail" path={`/clips/${clip.id}`} title={`${athleteName(a)} on Pitchside`} text={clip.caption ?? undefined} />
            )}
            <button onClick={() => { feedMuted = !muted; setMuted(!muted); }} aria-label={muted ? "Turn sound on" : "Mute"} className={railBtn}>
              <span className={railIcon}>{muted ? <VolumeX size={22} /> : <Volume2 size={22} />}</span>
              {muted ? "Sound" : "Mute"}
            </button>
          </div>
        </div>
        {commentsPanel}
      </article>
    );
  }

  return (
    <article className="mx-auto w-full max-w-[460px]">
      <header className="flex items-center gap-3 pb-3">
        <Link href={`/athletes/${a.id}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-kit font-display text-lg font-extrabold text-white" aria-hidden tabIndex={-1}>
          {ageGroup(a.birth_year)}
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <Link href={`/athletes/${a.id}`} className="font-bold hover:underline">{athleteName(a)}</Link>
          <p className="truncate text-sm text-ink-soft">
            {LEVEL_LABEL[a.level]?.replace(/ \(.*\)/, "")}{a.positions.length ? `, ${a.positions.slice(0, 2).join("/")}` : ""} · {timeAgo(clip.created_at)}
          </p>
        </div>
        {visibility === "private" && <span className="chip"><Lock size={12} /> Private</span>}
        <Menu items={isOwner ? ownerMenu : viewerMenu} />
      </header>

      <div className="overflow-hidden rounded-2xl bg-ink">
        {clip.video_url ? (
          <ClipPlayer src={clip.video_url} edits={clip.edits} className="aspect-[9/16] max-h-[78vh] w-full" />
        ) : (
          <div className="grid aspect-[9/16] max-h-[78vh] place-items-center text-sm text-white/60">This video couldn&apos;t load. Refresh to try again.</div>
        )}
      </div>

      <div className="flex items-center gap-1 pt-2">
        <button
          onClick={like}
          aria-pressed={liked}
          aria-label={liked ? "Unlike" : "Like"}
          className="flex items-center gap-1.5 rounded-full px-2.5 py-2 text-sm font-semibold hover:bg-paper"
        >
          <Heart key={popKey} size={22} className={liked ? "pop fill-red text-red" : "text-ink"} />
          <span className="num text-base">{likes}</span>
        </button>
        <button
          onClick={() => setShowComments((s) => !s)}
          aria-expanded={showComments}
          className="flex items-center gap-1.5 rounded-full px-2.5 py-2 text-sm font-semibold hover:bg-paper"
        >
          <MessageCircle size={22} />
          <span className="num text-base">{comments.length}</span>
        </button>
        {visibility === "public" && <ShareButton path={`/clips/${clip.id}`} title={`${athleteName(a)} on Pitchside`} text={clip.caption ?? undefined} />}
      </div>

      {clip.caption && <p className="px-1 text-[15px]"><Link href={`/athletes/${a.id}`} className="font-bold">{athleteName(a)}</Link> {clip.caption}</p>}

      {commentsPanel}
    </article>
  );
}
