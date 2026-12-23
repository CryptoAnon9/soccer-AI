"use client";

import { useDraft } from "@/lib/useDraft";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useContext, useEffect, useRef, useState, useTransition } from "react";
import { FeedRoot } from "@/components/feedRoot";
import { createPortal } from "react-dom";
import { useSheetDrag } from "@/components/useSheetDrag";
import { Bookmark, Check, Heart, MessageCircle, MoreHorizontal, Lock, Flag, Ban, Trash2, Globe, Send, Pencil, Play, Plus, Volume2, VolumeX, Target, X } from "lucide-react";
import type { Clip } from "@/lib/clips";
import { ageGroup, athleteName, LEVEL_LABEL } from "@/lib/constants";

import ClipPlayer from "@/components/ClipPlayer";
import ShareButton from "@/components/ShareButton";
import { addComment, toggleCommentLike, blockUser, deleteComment, deletePost, followFromClip, report, setPostVisibility, toggleLike, toggleSave } from "@/app/actions";
import { setFollowing, useFollowing } from "@/lib/followState";

const GENDER: Record<string, string> = { boys: "Boys", girls: "Girls", coed: "Coed" };

function compact(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}k` : String(n);
}

function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 604800) return `${Math.round(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Long captions show three lines; tapping opens the rest (and tapping again folds it back). */
function Caption({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 110 || text.split("\n").length > 3;
  if (!long) return <p className="mt-2 whitespace-pre-line text-[15px] leading-snug">{text}</p>;
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }} aria-expanded={open} className="mt-2 block w-full text-left">
      <span className={`block text-[15px] leading-snug ${open ? "max-h-[40vh] overflow-y-auto whitespace-pre-line" : "line-clamp-3"}`}>{text}</span>
      <span className="mt-0.5 block text-sm font-semibold opacity-70">{open ? "less" : "more"}</span>
    </button>
  );
}

function Menu({ items, onDark = false }: { items: { label: string; icon: typeof Flag; danger?: boolean; onClick: () => void }[]; onDark?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    // pointerdown fires the instant a finger touches anywhere else (mousedown arrives late on phones)
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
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
        <div role="menu" className="absolute right-0 top-11 z-10 w-52 overflow-hidden rounded-xl border border-line bg-paper py-1 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.35)]">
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

/** `visible`: most of the clip is on screen (it plays). `near`: within about a screen (start buffering). */
function useOnScreen<T extends Element>(enabled: boolean, startVisible = false) {
  const ref = useRef<T>(null);
  const rootRef = useContext(FeedRoot)?.root;
  // The first clip of the feed is on screen from the start, so it doesn't wait for the observer to say so.
  const [visible, setVisible] = useState(startVisible);
  const [near, setNear] = useState(startVisible);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    // Measure against the feed's own scroll box so "about a screen ahead" means the next clip.
    const root = rootRef?.current ?? null;
    const io = new IntersectionObserver(([e]) => setVisible(e.intersectionRatio >= 0.6), { root, threshold: [0, 0.6, 1] });
    const ahead = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { root, rootMargin: "120% 0px" });
    io.observe(el);
    ahead.observe(el);
    return () => { io.disconnect(); ahead.disconnect(); };
  }, [enabled, rootRef]);
  return [ref, visible, near] as const;
}

/** Re-signs a clip's links once if they stop working (links expire after a few hours). */
function useFreshUrls(clip: Clip) {
  const [urls, setUrls] = useState({ video: clip.video_url, poster: clip.poster_url });
  const tried = useRef(false);
  const refresh = () => {
    if (tried.current) return;
    tried.current = true;
    fetch(`/api/clips/${clip.id}/url`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { video_url: string | null; poster_url: string | null } | null) => {
        if (d?.video_url) setUrls({ video: d.video_url, poster: d.poster_url });
      })
      .catch(() => {});
  };
  return [urls, refresh] as const;
}

type Burst = { id: number; x: number; y: number };

// Sound choice carries across clips in the feed, like other video apps.
let feedMuted = true;

export default function ClipCard({ clip, me, variant = "card", priority = false }: { clip: Clip; me: string | null; variant?: "card" | "feed"; priority?: boolean }) {
  const feed = variant === "feed";
  const [stageRef, onScreen, near] = useOnScreen<HTMLDivElement>(feed, priority);
  const feedCtx = useContext(FeedRoot);
  const [urls, refreshUrls] = useFreshUrls(clip);
  const [paused, setPaused] = useState(false);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const lastTap = useRef(0);
  const tapTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(tapTimer.current), []);
  const [muted, setMuted] = useState(feedMuted);
  const [liked, setLiked] = useState(clip.liked_by_me);
  const [likes, setLikes] = useState(clip.like_count);
  const [popKey, setPopKey] = useState(0);
  const [saved, setSaved] = useState(clip.saved_by_me);
  const [savePop, setSavePop] = useState(0);
  const following = useFollowing(clip.athlete?.id ?? clip.id, clip.following);
  // The "+" turns into a tick for a moment after you follow, then goes away (TikTok does the same).
  const [justFollowed, setJustFollowed] = useState(false);
  const router = useRouter();
  const [comments, setComments] = useState(clip.comments);
  const [showComments, setShowComments] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLButtonElement>(null);
  // Drag down to close (and slide-away animation for every way of closing).
  const closeSheet = useSheetDrag(feed && showComments, () => setShowComments(false), sheetRef, listRef, backdropRef);

  // Feed comments open as a sheet: lock page scroll, close on Escape, focus the close button.
  useEffect(() => {
    if (!feed || !showComments) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeSheet();
    document.addEventListener("keydown", esc);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", esc); };
  }, [feed, showComments, closeSheet]);
  const [draft, setDraft] = useDraft(`comment:${clip.id}`);
  const [visibility, setVisibility] = useState(clip.visibility);
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  const a = clip.athlete;
  // Who the clip is about: a player (most clips) or a team (clips a coach posts for the whole team).
  const subj = a
    ? { isTeam: false, href: `/athletes/${a.id}`, name: athleteName(a), badge: ageGroup(a.birth_year), ownerId: a.owner_id,
        line: `${LEVEL_LABEL[a.level]?.replace(/ \(.*\)/, "") ?? ""}${a.positions.length ? `, ${a.positions.slice(0, 2).join("/")}` : ""}`,
        comments: a.comments_enabled, looking: a.looking_for_team }
    : { isTeam: true, href: `/teams/${clip.team?.id}`, name: `${clip.team?.club_name ?? ""} ${clip.team?.team_name ?? ""}`.trim() || "Team",
        badge: clip.team ? ageGroup(clip.team.birth_year) : "", ownerId: clip.team?.coach_id ?? "",
        line: `${clip.team ? GENDER[clip.team.gender] ?? "" : ""} · Team clip`, comments: true, looking: false };
  const isOwner = !!me && me === subj.ownerId;

  if (gone) return null;

  const needLogin = () => {
    if (!me) window.location.href = "/login";
    return !me;
  };

  const ownerMenu = [
    ...(subj.isTeam ? [] : [{ label: "Edit clip", icon: Pencil, onClick: () => { window.location.href = `/clips/${clip.id}/edit`; } }]),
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
        start(() => blockUser(subj.ownerId));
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

  const save = () => {
    if (needLogin()) return;
    const next = !saved;
    setSaved(next);
    if (next) setSavePop((k) => k + 1);
    start(async () => {
      const res = await toggleSave(clip.id, next);
      if (res.error) { setSaved(!next); alert(res.error); }
    });
  };

  const follow = () => {
    if (needLogin() || !a) return;
    setFollowing(a.id, true);
    setJustFollowed(true);
    window.setTimeout(() => setJustFollowed(false), 900);
    start(async () => {
      const res = await followFromClip(a.id, true);
      if (res.error) { setFollowing(a.id, false); setJustFollowed(false); alert(res.error); }
    });
  };
  const unfollow = () => {
    if (!a) return;
    setFollowing(a.id, false);
    start(async () => {
      const res = await followFromClip(a.id, false);
      if (res.error) setFollowing(a.id, true);
    });
  };

  // Heart a comment: flips instantly, then saves; flips back if the save fails.
  const likeComment = (id: string) => {
    if (!me) { router.push(`/login?next=${encodeURIComponent(`/clips/${clip.id}`)}`); return; }
    const cur = comments.find((x) => x.id === id);
    if (!cur) return;
    const next = !cur.liked;
    const flip = (on: boolean) => setComments((cs) => cs.map((x) => x.id === id ? { ...x, liked: on, likes: Math.max(0, (x.likes ?? 0) + (on ? 1 : -1)) } : x));
    flip(next);
    if (next && navigator.vibrate) navigator.vibrate(8);
    toggleCommentLike(id, next).then((r) => { if (r.error) flip(!next); }).catch(() => flip(!next));
  };
  const removeComment = (id: string) => { setComments((cs) => cs.filter((x) => x.id !== id)); start(() => deleteComment(id)); };
  const reportComment = (id: string) => {
    const reason = prompt("What's wrong with this comment?");
    if (reason === null) return;
    start(() => report({ commentId: id }, reason));
    alert("Reported. Our team reviews every report within 24 hours.");
  };
  const blockCommenter = (userId: string, author: string) => {
    if (!confirm(`Block ${author}? You won't see each other's players, clips or comments.`)) return;
    setComments((cs) => cs.filter((x) => x.user_id !== userId));
    start(() => blockUser(userId));
  };
  const sendComment = (e: React.FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !me) return;
    start(async () => {
      const res = await addComment(clip.id, body);
      if (res.error) return alert(res.error);
      setDraft("");
      setComments((cs) => [...cs, { id: crypto.randomUUID(), body, user_id: me, author: "You", created_at: new Date().toISOString() }]);
      requestAnimationFrame(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }));
    });
  };

  const commentList = comments.length === 0 ? (
    <div className="grid flex-1 place-items-center py-12 text-center">
      <div>
        <MessageCircle size={32} className="mx-auto text-line" />
        <p className="mt-3 font-bold">No comments yet</p>
        <p className="text-sm text-ink-soft">{subj.comments ? "Say something nice about the play." : "Comments are off for this player."}</p>
      </div>
    </div>
  ) : (
    <ul className="divide-y divide-line/70">
      {comments.map((c) => (
        <li key={c.id} className="flex gap-3 py-3.5" onDoubleClick={(e) => { if ((e.target as HTMLElement).closest("a,button")) return; likeComment(c.id); }}>
          {c.author_page ? (
            <Link href={c.author_page} tabIndex={-1} aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-kit-wash text-sm font-bold text-kit-deep active:scale-95">
              {c.author.trim().charAt(0).toUpperCase() || "?"}
            </Link>
          ) : (
            <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-kit-wash text-sm font-bold text-kit-deep">
              {c.author.trim().charAt(0).toUpperCase() || "?"}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[13px] leading-tight">
              {c.author_page
                ? <Link href={c.author_page} className="font-bold underline-offset-2 hover:underline">{c.author}</Link>
                : <span className="font-bold">{c.author}</span>}{" "}
              <span className="text-ink-soft">{timeAgo(c.created_at)}</span>
            </p>
            <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-snug">{c.body}</p>
            {(me === c.user_id || isOwner || (me && me !== c.user_id)) && (
              <p className="mt-1.5 flex gap-4 text-xs font-semibold text-ink-soft">
                {(me === c.user_id || isOwner) && <button type="button" className="hover:text-red" onClick={() => removeComment(c.id)}>Remove</button>}
                {me && me !== c.user_id && (
                  <>
                    <button type="button" className="hover:text-ink" onClick={() => reportComment(c.id)}>Report</button>
                    <button type="button" className="hover:text-red" onClick={() => blockCommenter(c.user_id, c.author)}>Block</button>
                  </>
                )}
              </p>
            )}
          </div>
          <button type="button" onClick={() => likeComment(c.id)} aria-pressed={!!c.liked} aria-label={c.liked ? "Unlike comment" : "Like comment"}
            className="-mr-1 flex w-9 shrink-0 flex-col items-center gap-0.5 self-start pt-1 text-ink-soft active:scale-90">
            <Heart size={17} className={c.liked ? "fill-red text-red" : ""} />
            <span className={`text-[11px] font-semibold tabular-nums ${c.likes ? "" : "invisible"}`}>{c.likes || 0}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  const composer = !subj.comments ? (
    comments.length > 0 ? <p className="text-center text-sm text-ink-soft">Comments are off for this player.</p> : null
  ) : me ? (
    <form onSubmit={sendComment} className="flex items-center gap-2">
      <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={300} enterKeyHint="send" autoCapitalize="sentences" placeholder="Add a comment" aria-label="Add a comment"
        className="h-11 w-full rounded-full border border-transparent bg-field px-4 text-[15px] placeholder:text-ink-soft/80 focus:border-kit focus:bg-paper focus:outline-none focus:ring-4 focus:ring-kit/15" />
      <button className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-kit text-white transition-colors hover:bg-kit-deep disabled:bg-line disabled:text-ink-soft" disabled={pending || !draft.trim()} aria-label="Post comment">
        <Send size={18} />
      </button>
    </form>
  ) : (
    <Link href={`/login?next=${encodeURIComponent(`/clips/${clip.id}`)}`} className="btn w-full">Sign in to comment</Link>
  );

  const commentsPanel = showComments && !feed && (
    <section className="mt-3 border-t border-line pt-1">
      {commentList}
      <div className="pt-2">{composer}</div>
    </section>
  );

  const commentsSheet = showComments && feed && typeof document !== "undefined" && createPortal(
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`Comments on ${subj.name}'s clip`}>
      <button ref={backdropRef} type="button" aria-label="Close comments" tabIndex={-1} onClick={closeSheet} className="sheet-fade absolute inset-0 cursor-default bg-black/55" />
      <div ref={sheetRef} className="sheet absolute inset-x-0 bottom-0 flex h-[78dvh] flex-col overflow-hidden rounded-t-3xl bg-paper text-ink lg:inset-y-0 lg:left-auto lg:h-full lg:w-[420px] lg:rounded-none lg:rounded-l-3xl">
        {/* grab handle: a taller invisible strip so it's easy to catch with a thumb */}
        <div aria-hidden className="flex h-5 shrink-0 cursor-grab items-center justify-center lg:hidden"><span className="h-1 w-10 rounded-full bg-line" /></div>
        <header className="flex shrink-0 items-center gap-3 border-b border-line px-5 py-3 lg:py-4">
          <h2 className="flex-1 font-display text-2xl font-extrabold leading-none">
            {comments.length === 1 ? "1 comment" : `${compact(comments.length)} comments`}
          </h2>
          <button ref={closeRef} type="button" className="icon-btn" onClick={closeSheet} aria-label="Close comments"><X size={20} /></button>
        </header>
        <div ref={listRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5">{commentList}</div>
        {composer && <footer className="shrink-0 border-t border-line bg-paper px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{composer}</footer>}
      </div>
    </div>,
    document.body,
  );

  if (feed) {
    // One tap pauses or plays; a quick second tap likes instead (never un-likes), with a heart where you tapped.
    const tapVideo = (e: React.MouseEvent<HTMLButtonElement>) => {
      const now = Date.now();
      if (now - lastTap.current < 240) {
        window.clearTimeout(tapTimer.current);
        lastTap.current = 0;
        const box = e.currentTarget.getBoundingClientRect();
        const id = now;
        setBursts((b) => [...b, { id, x: e.clientX - box.left, y: e.clientY - box.top }]);
        window.setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 800);
        if (!liked) like();
        return;
      }
      lastTap.current = now;
      tapTimer.current = window.setTimeout(() => setPaused((p) => !p), 240);
    };
    const railBtn = "group flex flex-col items-center gap-1 text-xs font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.5)]";
    const railIcon = "grid h-12 w-12 place-items-center rounded-full bg-white/10 transition-colors group-hover:bg-white/20 [@media(max-height:760px)]:h-10 [@media(max-height:760px)]:w-10";
    return (
      <article className="mx-auto h-full w-full max-w-[560px] snap-start snap-always">
        <div className="relative flex h-full items-center justify-center gap-3 md:pb-5 md:pt-14">
          <div ref={stageRef} className="relative h-full w-full overflow-hidden bg-black md:aspect-[9/16] md:w-auto md:max-w-full md:rounded-2xl">
            {urls.video ? (
              <button type="button" onClick={tapVideo} aria-label={paused ? "Play video. Double-tap to like" : "Pause video. Double-tap to like"} className="absolute inset-0 block cursor-pointer touch-manipulation select-none">
                <ClipPlayer src={urls.video} poster={urls.poster} priority={priority} preload={near ? "auto" : "metadata"} warm={near && !onScreen && (feedCtx?.active ?? true)} onError={refreshUrls} edits={clip.edits} active={onScreen && !paused && (feedCtx?.active ?? true)} muted={muted} className="h-full w-full" />
              </button>
            ) : (
              <div className="grid h-full place-items-center text-sm text-white/60">This video couldn&apos;t load. Refresh to try again.</div>
            )}
            {bursts.map((b) => (
              <Heart key={b.id} aria-hidden size={96} className="heart-burst pointer-events-none absolute fill-white text-white" style={{ left: b.x - 48, top: b.y - 48 }} />
            ))}
            {paused && (
              <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 grid h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/40 pl-1 text-white">
                <Play size={34} fill="currentColor" />
              </span>
            )}
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/75 to-transparent" />
            <div className="absolute right-3 top-3 flex items-center gap-2">
              {visibility === "private" && <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-xs font-bold text-ink"><Lock size={12} /> Private</span>}
              <Menu items={isOwner ? ownerMenu : viewerMenu} onDark />
            </div>
            <div className="absolute bottom-4 left-4 right-20 text-white md:right-4">
              <Link href={subj.href} className="block min-w-0 leading-tight">
                <span className="block font-display text-2xl font-extrabold hover:underline">{subj.name}</span>
                <span className="block truncate text-sm text-white/85">
                  {subj.badge} · {subj.line} · {timeAgo(clip.created_at)}
                </span>
              </Link>
              {clip.caption && <Caption text={clip.caption} />}
              {subj.looking && (
                <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-ink"><Target size={14} /> Looking for a team</span>
              )}
            </div>
          </div>

          <div className="absolute bottom-24 right-2 flex shrink-0 flex-col items-center gap-4 md:static md:self-end md:pb-6 [@media(max-height:760px)]:bottom-3 [@media(max-height:760px)]:gap-2.5">
            {/* The player's badge with a follow "+" under it, like the profile picture on TikTok */}
            <div className="relative mb-2.5">
              <Link href={subj.href} aria-label={`${subj.name}'s ${subj.isTeam ? "team page" : "profile"}`}
                className="grid h-12 w-12 place-items-center rounded-full border-2 border-white bg-white font-display text-lg font-extrabold text-ink shadow-[0_2px_8px_rgba(0,0,0,0.35)] transition-transform active:scale-90">
                {subj.badge}
              </Link>
              {!isOwner && !subj.isTeam && (!following || justFollowed) && (
                <button type="button" onClick={following ? undefined : follow} aria-label={following ? `Following ${subj.name}` : `Follow ${subj.name}`}
                  className={`absolute -bottom-2.5 left-1/2 grid h-6 w-6 -translate-x-1/2 place-items-center rounded-full border-2 border-white bg-ink text-white transition-all duration-300 active:scale-90 ${justFollowed ? "pop" : ""}`}>
                  {following ? <Check size={13} strokeWidth={3.2} /> : <Plus size={14} strokeWidth={3.2} />}
                </button>
              )}
            </div>
            <button onClick={like} aria-pressed={liked} aria-label={liked ? "Unlike" : "Like"} className={railBtn}>
              <span className={railIcon}><Heart key={popKey} size={24} className={liked ? "pop fill-white text-white" : ""} /></span>
              <span>{compact(likes)}</span>
            </button>
            <button onClick={() => setShowComments(true)} aria-haspopup="dialog" aria-label="Comments" className={railBtn}>
              <span className={railIcon}><MessageCircle size={24} /></span>
              <span>{compact(comments.length)}</span>
            </button>
            <button onClick={save} aria-pressed={saved} aria-label={saved ? "Remove from saved" : "Save clip"} className={railBtn}>
              <span className={railIcon}><Bookmark key={savePop} size={23} className={saved ? "pop fill-white text-white" : ""} /></span>
              <span>{saved ? "Saved" : "Save"}</span>
            </button>
            {visibility === "public" && (
              <ShareButton variant="rail" signedIn={!!me} path={`/clips/${clip.id}`} title={`${subj.name} on Wazza`} text={clip.caption ?? undefined} />
            )}
            <button onClick={() => { feedMuted = !muted; setMuted(!muted); }} aria-label={muted ? "Turn sound on" : "Mute"} className={railBtn}>
              <span className={railIcon}>{muted ? <VolumeX size={22} /> : <Volume2 size={22} />}</span>
              {muted ? "Sound" : "Mute"}
            </button>
          </div>
        </div>
        {commentsSheet}
      </article>
    );
  }

  return (
    <article className="mx-auto w-full max-w-[460px]">
      <header className="flex items-center gap-3 pb-3">
        <Link href={subj.href} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-kit font-display text-lg font-extrabold text-white" aria-hidden tabIndex={-1}>
          {subj.badge}
        </Link>
        <div className="min-w-0 flex-1 leading-tight">
          <Link href={subj.href} className="font-bold hover:underline">{subj.name}</Link>
          <p className="truncate text-sm text-ink-soft">
            {subj.line} · {timeAgo(clip.created_at)}
          </p>
        </div>
        {!isOwner && !subj.isTeam && (
          <button type="button" onClick={following ? unfollow : follow} aria-pressed={following}
            className={`h-8 shrink-0 rounded-full px-3.5 text-sm font-bold transition-colors active:scale-95 ${following ? "border border-line bg-paper text-ink-soft" : "bg-ink text-white"}`}>
            {following ? "Following" : "Follow"}
          </button>
        )}
        {visibility === "private" && <span className="chip"><Lock size={12} /> Private</span>}
        <Menu items={isOwner ? ownerMenu : viewerMenu} />
      </header>

      <div className="overflow-hidden rounded-2xl bg-ink">
        {urls.video ? (
          <ClipPlayer src={urls.video} poster={urls.poster} onError={refreshUrls} edits={clip.edits} className="aspect-[9/16] max-h-[78vh] w-full" />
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
          <Heart key={popKey} size={22} className={liked ? "pop fill-ink text-ink" : "text-ink"} />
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
        {visibility === "public" && <ShareButton signedIn={!!me} path={`/clips/${clip.id}`} title={`${subj.name} on Wazza`} text={clip.caption ?? undefined} />}
        <button onClick={save} aria-pressed={saved} aria-label={saved ? "Remove from saved" : "Save clip"}
          className="ml-auto flex items-center rounded-full px-2.5 py-2 hover:bg-paper">
          <Bookmark key={savePop} size={22} className={saved ? "pop fill-ink text-ink" : "text-ink"} />
        </button>
      </div>

      {clip.caption && <p className="px-1 text-[15px]"><Link href={subj.href} className="font-bold">{subj.name}</Link> {clip.caption}</p>}

      {commentsPanel}
    </article>
  );
}
