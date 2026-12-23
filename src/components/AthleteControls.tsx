"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Ban, Check, MessageCircleOff, MessageCircle, Plus, Search, UserPlus } from "lucide-react";
import { blockUser, toggleFollow, updateAthleteSettings } from "@/app/actions";

export default function AthleteControls(props: {
  athleteId: string;
  ownerId: string;
  isOwner: boolean;
  signedIn: boolean;
  following: boolean;
  lookingForTeam: boolean;
  commentsEnabled: boolean;
}) {
  const [following, setFollowing] = useState(props.following);
  const [looking, setLooking] = useState(props.lookingForTeam);
  const [comments, setComments] = useState(props.commentsEnabled);
  const [, start] = useTransition();

  if (props.isOwner) {
    return (
      <div className="space-y-2">
        <Link href={`/upload?athlete=${props.athleteId}`} className="btn w-full"><Plus size={18} /> Post a clip</Link>
        <div className="panel divide-y divide-line">
          <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 text-[15px] font-semibold">
            <span className="flex items-center gap-2.5"><Search size={18} className="text-ink-soft" /> Looking for a team</span>
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-kit)]" checked={looking}
              onChange={() => { setLooking(!looking); start(() => updateAthleteSettings(props.athleteId, { looking_for_team: !looking })); }} />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 text-[15px] font-semibold">
            <span className="flex items-center gap-2.5">{comments ? <MessageCircle size={18} className="text-ink-soft" /> : <MessageCircleOff size={18} className="text-ink-soft" />} Allow comments</span>
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-kit)]" checked={comments}
              onChange={() => { setComments(!comments); start(() => updateAthleteSettings(props.athleteId, { comments_enabled: !comments })); }} />
          </label>
        </div>
      </div>
    );
  }
  if (!props.signedIn) return <Link href={`/login?next=${encodeURIComponent(`/athletes/${props.athleteId}`)}`} className="btn w-full"><UserPlus size={18} /> Sign in to follow</Link>;
  return (
    <div className="flex gap-2">
      <button
        className={`${following ? "btn-ghost" : "btn"} flex-1`}
        onClick={() => { setFollowing(!following); start(() => toggleFollow(props.athleteId, !following)); }}
      >
        {following ? <><Check size={18} /> Following</> : <><UserPlus size={18} /> Follow</>}
      </button>
      <button
        className="btn-ghost px-3.5"
        aria-label="Block this account"
        title="Block this account"
        onClick={() => {
          if (!confirm("Block this account? You won't see their players, clips or comments.")) return;
          start(async () => { await blockUser(props.ownerId); window.location.href = "/"; });
        }}
      >
        <Ban size={18} />
      </button>
    </div>
  );
}
