import { Alert } from "react-native";
import { supabase } from "./supabase";

const REASONS = ["Inappropriate or sexual", "Bullying or harassment", "Shares personal info / asks for contact", "Violence or dangerous", "Spam or fake"];

/** Report flow with preset reasons (works on iOS and Android). */
export function reportContent(target: { postId?: string; commentId?: string; teamId?: string; athleteId?: string; messageId?: number }, reporterId: string) {
  Alert.alert("Report", "Why are you reporting this?", [
    ...REASONS.map((reason) => ({
      text: reason,
      onPress: async () => {
        await supabase.from("reports").insert({
          post_id: target.postId ?? null, comment_id: target.commentId ?? null, team_id: target.teamId ?? null, athlete_id: target.athleteId ?? null,
          ...(target.messageId ? { message_id: target.messageId } : {}),
          reporter_id: reporterId, reason,
        });
        Alert.alert("Thanks for reporting", "Our team reviews every report within 24 hours. You can also block this account.");
      },
    })),
    { text: "Cancel", style: "cancel" as const },
  ]);
}

/** Blocks an account: hides all their content both ways and stops follows. */
export function blockUser(blockedId: string, me: string, name: string, onDone?: () => void) {
  Alert.alert(`Block ${name}?`, "You won't see their players, clips or comments, and they can't comment on yours or contact you.", [
    { text: "Cancel", style: "cancel" },
    {
      text: "Block",
      style: "destructive",
      onPress: async () => {
        // look up their players BEFORE blocking (afterwards RLS hides them)
        const { data: theirs } = await supabase.from("athletes").select("id").eq("owner_id", blockedId);
        await supabase.from("blocks").insert({ blocker_id: me, blocked_id: blockedId });
        if (theirs?.length) await supabase.from("follows").delete().eq("follower_id", me).in("athlete_id", theirs.map((a) => a.id));
        onDone?.();
      },
    },
  ]);
}
