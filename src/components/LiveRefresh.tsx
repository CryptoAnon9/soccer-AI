"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Refreshes the page when a new message arrives in any of my chats (the database only sends me mine). */
export default function LiveRefresh({ channel }: { channel: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    const ch = supabase
      .channel(channel)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => router.refresh())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [channel, router]);
  return null;
}
