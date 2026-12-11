import { useLocalSearchParams, router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MoreHorizontal, Send } from "lucide-react-native";
import { Button, Field, Muted, s } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { colors } from "@/lib/constants";
import { blockUser, reportContent } from "@/lib/safety";
import { friendlyError, supabase } from "@/lib/supabase";

type C = { id: string; body: string; user_id: string; author: string };

export default function Comments() {
  const { postId } = useLocalSearchParams<{ postId: string }>();
  const { session } = useAuth();
  const me = session?.user.id ?? null;
  const [comments, setComments] = useState<C[]>([]);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const fetchAll = useCallback(async () => {
    const [{ data: post }, { data }] = await Promise.all([
      supabase.from("posts").select("athlete:athletes(owner_id, comments_enabled)").eq("id", postId).maybeSingle(),
      supabase.from("comments").select("id, body, user_id, author:profiles(display_name)").eq("post_id", postId).order("created_at"),
    ]);
     
    const a = (post as any)?.athlete;
    return {
      ownerId: (a?.owner_id as string) ?? null,
      enabled: (a?.comments_enabled as boolean) ?? false,
       
      comments: (data ?? []).map((c: any) => ({ id: c.id, body: c.body, user_id: c.user_id, author: c.author?.display_name ?? "Someone" })) as C[],
    };
  }, [postId]);
  const apply = useCallback((r: Awaited<ReturnType<typeof fetchAll>>) => {
    setOwnerId(r.ownerId);
    setEnabled(r.enabled);
    setComments(r.comments);
  }, []);
  const load = useCallback(() => fetchAll().then(apply), [fetchAll, apply]);
  useEffect(() => {
    let alive = true;
    fetchAll().then((r) => alive && apply(r));
    return () => { alive = false; };
  }, [fetchAll, apply]);

  async function send() {
    if (!me) return router.push("/sign-in");
    setBusy(true);
    const { error } = await supabase.from("comments").insert({ post_id: postId, user_id: me, body: draft.trim().slice(0, 300) });
    setBusy(false);
    if (error) return Alert.alert("Couldn't comment", friendlyError(error, "You can't comment on this clip."));
    setDraft("");
    load();
  }

  function menu(c: C) {
    if (!me) return;
    const canRemove = c.user_id === me || ownerId === me;
    Alert.alert(c.author, undefined, [
      ...(canRemove ? [{ text: "Delete comment", style: "destructive" as const, onPress: async () => { await supabase.from("comments").delete().eq("id", c.id); load(); } }] : []),
      ...(c.user_id !== me ? [
        { text: "Report comment", onPress: () => reportContent({ commentId: c.id }, me) },
        { text: `Block ${c.author}`, style: "destructive" as const, onPress: () => blockUser(c.user_id, me, c.author, load) },
      ] : []),
      { text: "Cancel", style: "cancel" as const },
    ]);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.field }} edges={["bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
        <FlatList
          data={comments}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          ListEmptyComponent={<Muted>No comments yet.</Muted>}
          renderItem={({ item }) => (
            <Pressable onLongPress={() => menu(item)} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={[s.body, { flex: 1 }]}><Text style={s.bold}>{item.author}</Text> {item.body}</Text>
              {me && <Pressable onPress={() => menu(item)} hitSlop={12} accessibilityLabel="Comment options"><MoreHorizontal size={20} color={colors.inkSoft} /></Pressable>}
            </Pressable>
          )}
        />
        <View style={{ padding: 12, gap: 8, borderTopWidth: 1, borderColor: colors.line, backgroundColor: "#fff" }}>
          {enabled ? (
            me ? (
              <>
                <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                  <View style={{ flex: 1 }}><Field value={draft} onChangeText={setDraft} placeholder="Add a comment" maxLength={300} style={{ borderRadius: 999 }} /></View>
                  <Pressable onPress={send} disabled={busy || !draft.trim()} accessibilityLabel="Post comment"
                    style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.kit, opacity: busy || !draft.trim() ? 0.45 : 1, alignItems: "center", justifyContent: "center" }}>
                    <Send size={20} color="#fff" />
                  </Pressable>
                </View>
              </>
            ) : <Button title="Sign in to comment" onPress={() => router.push("/sign-in")} />
          ) : <Muted>Comments are turned off for this player.</Muted>}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
