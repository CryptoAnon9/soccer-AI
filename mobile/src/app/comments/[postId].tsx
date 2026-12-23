import { useLocalSearchParams, router, Stack } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Platform, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Heart, MessageCircle, Send, X } from "lucide-react-native";
import { Button, Press } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { pagesFor } from "@/lib/people";
import { useDraft } from "@/lib/useDraft";
import { colors, fonts } from "@/lib/constants";
import { blockUser, reportContent } from "@/lib/safety";
import { friendlyError, supabase } from "@/lib/supabase";

type C = { id: string; body: string; user_id: string; author: string; created_at: string; page?: string; likes: number; liked: boolean };

function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 604800) return `${Math.round(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function Comments() {
  const { postId } = useLocalSearchParams<{ postId: string }>();
  const { session } = useAuth();
  const me = session?.user.id ?? null;
  const [comments, setComments] = useState<C[]>([]);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useDraft(`comment:${postId}`);
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<C>>(null);

  const fetchAll = useCallback(async () => {
    const [{ data: post }, { data }] = await Promise.all([
      // Named link: athletes.featured_post_id is a second posts<->athletes relationship.
      supabase.from("posts").select("athlete:athletes!posts_athlete_id_fkey(owner_id, comments_enabled)").eq("id", postId).maybeSingle(),
      supabase.from("comments").select("id, body, user_id, created_at, author:profiles!comments_user_id_fkey(display_name)").eq("post_id", postId).order("created_at"),
    ]);
    const a = (post as any)?.athlete;
    const ids = (data ?? []).map((c: any) => c.id as string);
    const [pages, { data: hearts }] = await Promise.all([
      pagesFor((data ?? []).map((c: any) => c.user_id as string)),
      // Comment hearts (migration 0023); before it runs this just comes back empty.
      ids.length ? supabase.from("comment_likes").select("comment_id, user_id").in("comment_id", ids) : Promise.resolve({ data: [] as { comment_id: string; user_id: string }[] }),
    ]);
    const count = new Map<string, number>();
    const mine = new Set<string>();
    for (const h of (hearts ?? []) as { comment_id: string; user_id: string }[]) {
      count.set(h.comment_id, (count.get(h.comment_id) ?? 0) + 1);
      if (h.user_id === me) mine.add(h.comment_id);
    }
    return {
      ownerId: (a?.owner_id as string) ?? null,
      enabled: (a?.comments_enabled as boolean) ?? false,
      comments: (data ?? []).map((c: any) => ({ id: c.id, body: c.body, user_id: c.user_id, created_at: c.created_at, author: c.author?.display_name ?? "Someone", page: pages.get(c.user_id), likes: count.get(c.id) ?? 0, liked: mine.has(c.id) })) as C[],
    };
  }, [postId, me]);
  const apply = useCallback((r: Awaited<ReturnType<typeof fetchAll>>) => {
    setOwnerId(r.ownerId);
    setEnabled(r.enabled);
    setComments(r.comments);
    setLoaded(true);
  }, []);
  const load = useCallback(() => fetchAll().then(apply), [fetchAll, apply]);
  useEffect(() => {
    let alive = true;
    fetchAll().then((r) => alive && apply(r));
    return () => { alive = false; };
  }, [fetchAll, apply]);

  async function send() {
    if (!me) return router.push("/sign-in");
    const body = draft.trim().slice(0, 300);
    if (!body) return;
    setBusy(true);
    const { error } = await supabase.from("comments").insert({ post_id: postId, user_id: me, body });
    setBusy(false);
    if (error) return Alert.alert("Couldn't comment", friendlyError(error, "You can't comment on this clip."));
    setDraft("");
    await load();
    setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
  }

  // Heart a comment: flips instantly, then saves; flips back if the save fails.
  async function like(c: C) {
    if (!me) return router.push("/sign-in");
    const next = !c.liked;
    const flip = (on: boolean) => setComments((cs) => cs.map((x) => x.id === c.id ? { ...x, liked: on, likes: Math.max(0, x.likes + (on ? 1 : -1)) } : x));
    flip(next);
    if (next) Haptics.selectionAsync().catch(() => {});
    const { error } = next
      ? await supabase.from("comment_likes").upsert({ comment_id: c.id, user_id: me }, { onConflict: "comment_id,user_id", ignoreDuplicates: true })
      : await supabase.from("comment_likes").delete().eq("comment_id", c.id).eq("user_id", me);
    if (error) flip(!next);
  }

  function remove(c: C) {
    Alert.alert("Delete comment?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => { await supabase.from("comments").delete().eq("id", c.id); load(); } },
    ]);
  }

  const title = comments.length === 1 ? "1 comment" : `${comments.length} comments`;
  const canSend = !busy && !!draft.trim();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }} edges={["bottom"]}>
      <Stack.Screen options={{ title: loaded ? title : "Comments" }} />
      {/* The sheet's own header (the system grab handle sits above it). */}
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 20, paddingRight: 10, paddingTop: 18, paddingBottom: 10, borderBottomWidth: 1, borderColor: colors.line }}>
        <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 22, color: colors.ink }}>{loaded ? title : "Comments"}</Text>
        <Press onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close comments" style={{ padding: 8 }}>
          <X size={22} color={colors.ink} />
        </Press>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 40 : 0}>
        <FlatList
          ref={list}
          data={comments}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 4, flexGrow: 1 }}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.line, marginLeft: 48 }} />}
          ListEmptyComponent={
            loaded ? (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 60, gap: 6 }}>
                <MessageCircle size={32} color={colors.line} />
                <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.ink, marginTop: 6 }}>No comments yet</Text>
                <Text style={{ fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft }}>{enabled ? "Say something nice about the play." : "Comments are off for this player."}</Text>
              </View>
            ) : undefined
          }
          renderItem={({ item }) => {
            const canRemove = me && (item.user_id === me || ownerId === me);
            const canFlag = me && item.user_id !== me;
            return (
              <View style={{ flexDirection: "row", gap: 12, paddingVertical: 14 }}>
                <Press disabled={!item.page} onPress={() => item.page && router.push(item.page as never)} accessibilityLabel={item.page ? `Open ${item.author}'s page` : undefined}
                  style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.kitWash, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.kitDeep }}>{item.author.trim().charAt(0).toUpperCase() || "?"}</Text>
                </Press>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 13, color: colors.inkSoft, fontFamily: fonts.body }}>
                    <Text suppressHighlighting onPress={item.page ? () => router.push(item.page as never) : undefined} style={{ fontFamily: fonts.bold, color: colors.ink }}>{item.author}</Text>  {timeAgo(item.created_at)}
                  </Text>
                  <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.ink, marginTop: 3 }}>{item.body}</Text>
                  {(canRemove || canFlag) && (
                    <View style={{ flexDirection: "row", gap: 18, marginTop: 6 }}>
                      {canRemove && <Press onPress={() => remove(item)} hitSlop={8}><Text style={actionText}>Remove</Text></Press>}
                      {canFlag && (
                        <>
                          <Press onPress={() => reportContent({ commentId: item.id }, me!)} hitSlop={8}><Text style={actionText}>Report</Text></Press>
                          <Press onPress={() => blockUser(item.user_id, me!, item.author, load)} hitSlop={8}><Text style={actionText}>Block</Text></Press>
                        </>
                      )}
                    </View>
                  )}
                </View>
                <Press onPress={() => like(item)} hitSlop={10} accessibilityRole="button" accessibilityLabel={item.liked ? "Unlike comment" : "Like comment"} accessibilityState={{ selected: item.liked }}
                  style={{ width: 32, alignItems: "center", gap: 2, paddingTop: 2 }}>
                  <Heart size={18} color={item.liked ? colors.red : colors.inkSoft} fill={item.liked ? colors.red : "transparent"} />
                  <Text style={{ fontFamily: fonts.semi, fontSize: 11, color: colors.inkSoft, opacity: item.likes ? 1 : 0 }}>{item.likes || 0}</Text>
                </Press>
              </View>
            );
          }}
        />
        <View style={{ paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.paper }}>
          {enabled ? (
            me ? (
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="Add a comment"
                  placeholderTextColor={colors.inkSoft}
                  maxLength={300}
                  returnKeyType="send"
                  onSubmitEditing={send}
                  accessibilityLabel="Add a comment"
                  style={{ flex: 1, height: 44, borderRadius: 22, backgroundColor: colors.field, paddingHorizontal: 16, fontFamily: fonts.body, fontSize: 15, color: colors.ink }}
                />
                <Press onPress={send} disabled={!canSend} accessibilityLabel="Post comment"
                  style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: canSend ? colors.kit : colors.line, alignItems: "center", justifyContent: "center" }}>
                  <Send size={19} color={canSend ? "#fff" : colors.inkSoft} />
                </Press>
              </View>
            ) : <Button title="Sign in to comment" onPress={() => router.push("/sign-in")} />
          ) : comments.length > 0 ? (
            <Text style={{ textAlign: "center", fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft }}>Comments are off for this player.</Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const actionText = { fontFamily: fonts.semi, fontSize: 12, color: colors.inkSoft } as const;
