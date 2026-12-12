"use client";

import { useState, useTransition } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { toggleShortlist } from "@/app/actions";

export default function ShortlistButton({ athleteId, saved }: { athleteId: string; saved: boolean }) {
  const [on, setOn] = useState(saved);
  const [, start] = useTransition();
  return (
    <button type="button" className={on ? "btn w-full" : "btn-ghost w-full"} aria-pressed={on}
      onClick={() => { setOn(!on); start(() => toggleShortlist(athleteId, !on)); }}>
      {on ? <BookmarkCheck size={18} /> : <Bookmark size={18} />} {on ? "On your shortlist" : "Save to shortlist"}
    </button>
  );
}
