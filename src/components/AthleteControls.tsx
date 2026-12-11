"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toggleFollow, updateAthleteSettings } from "@/app/actions";

export default function AthleteControls(props: {
  athleteId: string;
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
      <div className="flex flex-wrap gap-2 pt-2">
        <Link href={`/upload?athlete=${props.athleteId}`} className="btn">Post a clip</Link>
        <button className="btn-ghost" onClick={() => { setLooking(!looking); start(() => updateAthleteSettings(props.athleteId, { looking_for_team: !looking })); }}>
          {looking ? "Stop looking for a team" : "Mark as looking for a team"}
        </button>
        <button className="btn-ghost" onClick={() => { setComments(!comments); start(() => updateAthleteSettings(props.athleteId, { comments_enabled: !comments })); }}>
          {comments ? "Turn comments off" : "Turn comments on"}
        </button>
      </div>
    );
  }
  if (!props.signedIn) return <Link href="/login" className="btn mt-2">Sign in to follow</Link>;
  return (
    <button
      className={following ? "btn-ghost mt-2" : "btn mt-2"}
      onClick={() => { setFollowing(!following); start(() => toggleFollow(props.athleteId, !following)); }}
    >
      {following ? "Following" : "Follow"}
    </button>
  );
}
