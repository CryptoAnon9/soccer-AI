"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

/** Records that a verified coach opened this card (the database ignores everyone else). */
export default function CardViewTracker({ athleteId }: { athleteId: string }) {
  useEffect(() => {
    createClient().rpc("record_card_view", { athlete: athleteId }).then(() => {});
  }, [athleteId]);
  return null;
}
