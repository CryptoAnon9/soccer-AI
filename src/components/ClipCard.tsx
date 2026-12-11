"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { Clip } from "@/lib/clips";
import { ageGroup, athleteName, LEVEL_LABEL } from "@/lib/constants";
import { addComment, blockUser, deleteComment, deletePost, report, setPostVisibility, toggleLike } from "@/app/actions";

export default function ClipCard({ clip, me }: { clip: Clip; me: string | null }) {
  const [liked, setLiked] = useState(clip.liked_by_me);
  const [likes, setLikes] = useState(clip.like_count);
  const [comments, setComments] = useState(clip.comments);
  const [showComments, setShowComments] = useState(false);
  const [draft, setDraft] = useState("");
  const [visibility, setVisibility] = useState(clip.visibility);
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  const isOwner = me === clip.athlete.owner_id;

  if (gone) return null;

  const needLogin = () => {
    if (!me) window.location.href = "/login";
    return !me;
  };

  return (
    <article className="card space-y-3">
      <div className="flex items-center justify-between">
        <Link href={`/athletes/${clip.athlete.id}`} className="font-semibold hover:underline">
          {athleteName(clip.athlete)}
        </Link>
        <div className="flex gap-1">
          <span className="chip">{ageGroup(clip.athlete.birth_year)}</span>
          <span className="chip">{LEVEL_LABEL[clip.athlete.level]}</span>
          {clip.athlete.positions.slice(0, 2).map((p) => (
            <span key={p} className="chip">{p}</span>
          ))}
          {visibility === "private" && <span className="chip bg-amber-100 text-amber-800">🔒 Private</span>}
        </div>
      </div>

      {clip.video_url ? (
        <video src={clip.video_url} controls playsInline preload="metadata" className="aspect-[9/16] max-h-[70vh] w-full rounded-xl bg-black object-contain" />
      ) : (
        <div className="grid aspect-video place-items-center rounded-xl bg-neutral-100 text-sm text-neutral-500">Video unavailable</div>
      )}

      {clip.caption && <p className="text-sm">{clip.caption}</p>}

      <div className="flex items-center gap-4 text-sm">
        <button
          onClick={() => {
            if (needLogin()) return;
            const next = !liked;
            setLiked(next);
            setLikes((n) => n + (next ? 1 : -1));
            start(() => toggleLike(clip.id, next));
          }}
          className={liked ? "font-semibold text-pitch" : "text-neutral-600"}
        >
          {liked ? "💚" : "🤍"} {likes}
        </button>
        <button onClick={() => setShowComments((s) => !s)} className="text-neutral-600">
          💬 {comments.length}
        </button>
        {isOwner ? (
          <>
            <button
              disabled={pending}
              onClick={() => {
                const next = visibility === "public" ? "private" : "public";
                setVisibility(next);
                start(() => setPostVisibility(clip.id, next));
              }}
              className="ml-auto text-neutral-600"
            >
              {visibility === "public" ? "Make private" : "Make public"}
            </button>
            <button
              onClick={() => {
                if (!confirm("Delete this clip?")) return;
                setGone(true);
                start(() => deletePost(clip.id));
              }}
              className="text-red-600"
            >
              Delete
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => {
                if (needLogin()) return;
                const reason = prompt("What's wrong with this clip?");
                if (reason === null) return;
                start(() => report({ postId: clip.id }, reason));
                alert("Thanks. Our team reviews every report within 24 hours.");
              }}
              className="ml-auto text-neutral-400 hover:text-red-600"
            >
              Report
            </button>
            <button
              onClick={() => {
                if (needLogin()) return;
                if (!confirm("Block this account? You won't see their players, clips or comments, and they can't interact with you.")) return;
                setGone(true);
                start(() => blockUser(clip.athlete.owner_id));
              }}
              className="text-neutral-400 hover:text-red-600"
            >
              Block
            </button>
          </>
        )}
      </div>

      {showComments && (
        <div className="space-y-2 border-t border-neutral-100 pt-3">
          {comments.map((c) => (
            <div key={c.id} className="flex items-start justify-between gap-2 text-sm">
              <p><span className="font-semibold">{c.author}</span> {c.body}</p>
              <span className="flex shrink-0 gap-2">
                {(me === c.user_id || isOwner) && (
                  <button
                    className="text-xs text-neutral-400 hover:text-red-600"
                    onClick={() => {
                      setComments((cs) => cs.filter((x) => x.id !== c.id));
                      start(() => deleteComment(c.id));
                    }}
                  >
                    remove
                  </button>
                )}
                {me && me !== c.user_id && (
                  <>
                    <button
                      className="text-xs text-neutral-400 hover:text-red-600"
                      onClick={() => {
                        const reason = prompt("What's wrong with this comment?");
                        if (reason === null) return;
                        start(() => report({ commentId: c.id }, reason));
                        alert("Thanks. Our team reviews every report within 24 hours.");
                      }}
                    >
                      report
                    </button>
                    <button
                      className="text-xs text-neutral-400 hover:text-red-600"
                      onClick={() => {
                        if (!confirm(`Block ${c.author}?`)) return;
                        setComments((cs) => cs.filter((x) => x.user_id !== c.user_id));
                        start(() => blockUser(c.user_id));
                      }}
                    >
                      block
                    </button>
                  </>
                )}
              </span>
            </div>
          ))}
          {clip.athlete.comments_enabled ? (
            me && (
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
                className="flex gap-2"
              >
                <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={300} placeholder="Add a comment…" className="input" />
                <button className="btn" disabled={pending}>Post</button>
              </form>
            )
          ) : (
            <p className="text-xs text-neutral-500">Comments are turned off for this player.</p>
          )}
        </div>
      )}
    </article>
  );
}
