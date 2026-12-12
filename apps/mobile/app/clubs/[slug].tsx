import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, Cover, ErrorNote, Field, Loading, T } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { ago, type ClubDetail } from "@/lib/social";
import { color, font } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

export default function Club() {
  const { slug, invite } = useLocalSearchParams<{ slug: string; invite?: string }>();
  const path = `/clubs/${encodeURIComponent(slug)}`;
  const { data, error, loading, refresh } = useApi<ClubDetail>(`${path}${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`);
  const [text, setText] = useState("");
  const [chapter, setChapter] = useState("");
  const [busy, setBusy] = useState<"join" | "post" | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function join() {
    setBusy("join");
    setNote(null);
    try {
      await api(`${path}/join`, { method: "POST", body: invite ? { invite } : {} });
      await refresh();
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : "Couldn't join. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function post() {
    const n = chapter.trim() ? Number(chapter) : null;
    if (n !== null && (!Number.isInteger(n) || n < 1)) return setNote("The chapter should be a whole number.");
    setBusy("post");
    setNote(null);
    try {
      await api(`${path}/posts`, { method: "POST", body: { text, chapter: n } });
      setText("");
      setChapter("");
      await refresh();
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : "Couldn't post. Try again.");
    } finally {
      setBusy(null);
    }
  }

  function remove(id: string) {
    Alert.alert("Remove this post?", undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await api(`${path}/posts/${id}`, { method: "DELETE" });
            await refresh();
          } catch (e) {
            setNote(e instanceof ApiError ? e.message : "Couldn't remove it.");
          }
        },
      },
    ]);
  }

  return (
    <Screen top={false} onRefresh={() => void refresh()} refreshing={loading}>
      <Stack.Screen options={{ title: data?.club.name ?? "Club" }} />
      {error ? (
        <Section>
          <ErrorNote message={error} />
        </Section>
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Section>
            {data.club.description ? <T style={{ color: color.body }}>{data.club.description}</T> : null}
            <Caption>
              {data.members.length} {data.members.length === 1 ? "member" : "members"} · {data.club.isPublic ? "public" : "private"}
            </Caption>
            {data.book ? (
              <Pressable accessibilityRole="link" onPress={() => router.push(`/book/${data.book!.slug}`)} style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
                <Cover title={data.book.title} author={data.book.author} coverUrl={data.book.coverUrl} width={52} />
                <View style={{ flex: 1 }}>
                  <Caption>Reading together</Caption>
                  <T style={{ fontFamily: font.medium }}>{data.book.title}</T>
                  <Caption>{data.book.author}</Caption>
                </View>
              </Pressable>
            ) : null}
            {data.me ? null : <Button label="Join the club" busy={busy === "join"} onPress={join} />}
            {data.book && data.me ? <Button variant="secondary" label="Read the book" onPress={() => router.push(`/read/${data.book!.slug}`)} /> : null}
            <ErrorNote message={note} />
          </Section>

          {data.me ? (
            <Section>
              <T style={{ fontFamily: font.medium, fontSize: 16 }}>Discussion</T>
              <Field label="Your post" value={text} onChangeText={setText} multiline maxLength={2000} placeholder="What did you think?" style={{ minHeight: 80, textAlignVertical: "top" }} />
              {data.book ? (
                <Field
                  label="About chapter (optional)"
                  value={chapter}
                  onChangeText={setChapter}
                  keyboardType="number-pad"
                  help="Members who haven't reached this chapter see the post hidden, so nothing is spoiled."
                />
              ) : null}
              <Button label="Post" busy={busy === "post"} disabled={!text.trim()} onPress={post} />
              {data.posts.length === 0 ? <T style={{ color: color.muted }}>No posts yet. Start the conversation.</T> : null}
              {data.posts.map((p) => (
                <View key={p.id} style={{ flexDirection: "row", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.border }}>
                  <Avatar name={p.name} url={p.avatarUrl} size={30} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Caption>
                      {p.own ? "You" : p.name} · {ago(p.createdAt)}
                      {p.chapter ? ` · chapter ${p.chapter}` : ""}
                    </Caption>
                    {p.hidden ? (
                      <T style={{ color: color.muted, fontStyle: "italic", fontSize: 14 }}>Hidden until you reach chapter {p.chapter}.</T>
                    ) : (
                      <T style={{ color: color.body, fontSize: 14 }}>{p.text}</T>
                    )}
                    {p.canDelete ? (
                      <Pressable accessibilityRole="button" onPress={() => remove(p.id)} hitSlop={8}>
                        <Caption>Remove</Caption>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))}
            </Section>
          ) : (
            <Section>
              <Caption>Join to read and write in the discussion.</Caption>
            </Section>
          )}

          <Section>
            <T style={{ fontFamily: font.medium, fontSize: 16 }}>Members</T>
            {data.members.map((m, i) => (
              <Pressable
                key={`${m.username ?? m.name}-${i}`}
                disabled={!m.username}
                onPress={() => m.username && router.push(`/u/${m.username}`)}
                style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 8 }}
              >
                <Avatar name={m.name} url={m.avatarUrl} size={30} />
                <T style={{ flex: 1 }} numberOfLines={1}>
                  {m.you ? "You" : m.name}
                  {m.role === "owner" ? <Caption> · started the club</Caption> : null}
                </T>
                {m.percent !== null ? <Caption>{Math.round(m.percent)}%</Caption> : null}
              </Pressable>
            ))}
          </Section>
        </>
      )}
    </Screen>
  );
}
