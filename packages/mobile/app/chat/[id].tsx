import { useCallback, useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Fonts } from "@/constants/theme";
import { useMe } from "@/queries/me";
import { useChatGroups, useMessages, useSendMessage, useSetMute } from "@/queries/chat";
import { setActiveChat } from "@/lib/push";
import { errMessage } from "@/lib/api";
import { clock, dateOf, toDate } from "@/lib/format";
import { Avatar, C, Empty, ErrorNote, IconButton, Loading, ScreenHeader, s } from "@/components/ui";

type Msg = NonNullable<ReturnType<typeof useMessages>["data"]>[number];
type Item = { kind: "day"; key: string; label: string } | { kind: "msg"; key: string; m: Msg; showName: boolean; tail: boolean };

export default function ChatRoom() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const groupId = Number(id);
  const me = useMe().data;
  const groups = useChatGroups();
  const group = groups.data?.groups.find((g) => g.id === groupId);
  const msgs = useMessages(groupId);
  const send = useSendMessage(groupId, {
    id: me?.id ?? "", name: me?.name ?? "", avatarColor: me?.avatarColor ?? C.gold, position: me?.position ?? "",
  });
  const mute = useSetMute();
  const [text, setText] = useState("");
  const insets = useSafeAreaInsets();

  // No banner for messages in the chat you're looking at.
  useFocusEffect(
    useCallback(() => {
      setActiveChat(groupId);
      return () => setActiveChat(null);
    }, [groupId]),
  );

  const items = useMemo(() => {
    const out: Item[] = [];
    const list = msgs.data ?? [];
    let lastDay = "";
    list.forEach((m, i) => {
      const day = toDate(m.createdAt).toDateString();
      if (day !== lastDay) {
        const today = new Date().toDateString();
        out.push({ kind: "day", key: `d-${day}`, label: day === today ? "Today" : dateOf(m.createdAt) });
        lastDay = day;
      }
      const prev = list[i - 1];
      const nextM = list[i + 1];
      const sameAsPrev = prev && prev.userId === m.userId && toDate(prev.createdAt).toDateString() === day;
      const sameAsNext = nextM && nextM.userId === m.userId && toDate(nextM.createdAt).toDateString() === day;
      out.push({ kind: "msg", key: `m-${m.id}`, m, showName: !m.mine && !sameAsPrev, tail: !sameAsNext });
    });
    return out.reverse();
  }, [msgs.data]);

  const onSend = () => {
    const body = text.trim();
    if (!body || send.isPending) return;
    setText("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    send.mutate({ groupId, body }, { onError: () => setText(body) });
  };

  const muted = !!group?.muted;

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
      <ScreenHeader
        title={group?.name ?? "Chat"}
        eyebrow="Team chat"
        right={
          <View style={{ flexDirection: "row" }}>
            <IconButton
              icon={muted ? "notifications-off-outline" : "notifications-outline"}
              label={muted ? "Turn alerts on for this group" : "Mute alerts for this group"}
              color={muted ? C.mutedForeground : C.foreground}
              onPress={() => group && mute.mutate({ groupId, muted: !muted })}
            />
            <IconButton icon="people-outline" label="Members" onPress={() => router.push(`/chat/members?id=${groupId}`)} />
          </View>
        }
      />
      {muted ? (
        <Pressable accessibilityRole="button" onPress={() => mute.mutate({ groupId, muted: false })} style={{ backgroundColor: "#EBE3D4", paddingVertical: 7, paddingHorizontal: 16, flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Ionicons name="notifications-off-outline" size={13} color={C.mutedForeground} />
          <Text style={[s.hint, { flex: 1 }]}>Alerts are off for this group. Tap to turn them on.</Text>
        </Pressable>
      ) : null}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}>
        {msgs.isLoading ? (
          <Loading full label="Loading messages…" />
        ) : msgs.error ? (
          <View style={{ padding: 16 }}>
            <ErrorNote message={errMessage(msgs.error)} onRetry={() => msgs.refetch()} />
          </View>
        ) : items.length === 0 ? (
          <View style={{ flex: 1, justifyContent: "center" }}>
            <Empty icon="chatbubble-ellipses-outline" title="No messages yet" body="Say hello to the team." />
          </View>
        ) : (
          <FlatList
            inverted
            data={items}
            keyExtractor={(i) => i.key}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 12 }}
            renderItem={({ item }) => (item.kind === "day" ? <DayChip label={item.label} /> : <Bubble m={item.m} showName={item.showName} tail={item.tail} />)}
          />
        )}

        {send.error ? <Text style={[s.hint, { color: C.destructive, paddingHorizontal: 16, paddingBottom: 4 }]}>Not sent — {errMessage(send.error)}</Text> : null}
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 10), backgroundColor: "#FFFCF6", borderTopWidth: 0.5, borderTopColor: C.border }}>
          <TextInput
            accessibilityLabel="Message"
            value={text}
            onChangeText={setText}
            placeholder={group ? `Message ${group.name}` : "Message"}
            placeholderTextColor="#A39584"
            multiline
            maxLength={4000}
            style={{ flex: 1, minHeight: 42, maxHeight: 120, borderRadius: 21, backgroundColor: C.background, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontFamily: Fonts.sans, fontSize: 15.5, color: C.foreground }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send message"
            disabled={!text.trim()}
            onPress={onSend}
            style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, backgroundColor: text.trim() ? C.primary : "#D9CDB8", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}
          >
            <Ionicons name="arrow-up" size={21} color="#FFFCF6" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function DayChip({ label }: { label: string }) {
  return (
    <View style={{ alignItems: "center", marginVertical: 10 }}>
      <Text style={[s.eyebrow, { backgroundColor: "#EBE3D4", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: "hidden" }]}>{label}</Text>
    </View>
  );
}

function Bubble({ m, showName, tail }: { m: Msg; showName: boolean; tail: boolean }) {
  const pending = m.id < 0;
  return (
    <View style={{ flexDirection: "row", justifyContent: m.mine ? "flex-end" : "flex-start", alignItems: "flex-end", gap: 8, marginBottom: tail ? 10 : 3 }}>
      {!m.mine ? <View style={{ width: 30 }}>{tail ? <Avatar name={m.name} color={m.avatarColor} size={30} /> : null}</View> : null}
      <View style={{ maxWidth: "78%" }}>
        {showName ? (
          <Text style={[s.hint, { marginLeft: 4, marginBottom: 3 }]}>
            <Text style={{ fontFamily: Fonts.sansSemi, color: C.foreground }}>{m.name}</Text>
            {m.position ? ` · ${m.position}` : ""}
          </Text>
        ) : null}
        <View
          style={{
            backgroundColor: m.mine ? C.ink : C.card,
            borderRadius: 18,
            borderBottomRightRadius: m.mine && tail ? 5 : 18,
            borderBottomLeftRadius: !m.mine && tail ? 5 : 18,
            paddingHorizontal: 14,
            paddingVertical: 9,
            borderWidth: m.mine ? 0 : 0.5,
            borderColor: C.border,
            opacity: pending ? 0.6 : 1,
          }}
        >
          <Text selectable style={[s.body, { color: m.mine ? C.paper : C.foreground, fontSize: 15 }]}>{m.body}</Text>
          <Text style={{ fontFamily: Fonts.sans, fontSize: 10.5, color: m.mine ? "#9C8F80" : C.mutedForeground, alignSelf: "flex-end", marginTop: 2 }}>
            {pending ? "Sending…" : clock(m.createdAt)}
          </Text>
        </View>
      </View>
    </View>
  );
}
