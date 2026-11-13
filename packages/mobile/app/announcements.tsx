import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Fonts } from "@/constants/theme";
import { useMe } from "@/queries/me";
import { useAnnouncements, useMarkRead } from "@/queries/announcements";
import { errMessage } from "@/lib/api";
import { dateOf, toDate } from "@/lib/format";
import { webHref } from "@/lib/links";
import { Button, C, Card, Empty, ErrorNote, Loading, Pill, Reveal, ScreenHeader, s } from "@/components/ui";

export default function Announcements() {
  const me = useMe().data;
  const q = useAnnouncements();
  const mark = useMarkRead();
  const [open, setOpen] = useState<number | null>(null);
  const items = [...(q.data?.items ?? [])].sort((a, b) => Number(b.pinned) - Number(a.pinned) || +toDate(b.createdAt) - +toDate(a.createdAt));
  const unread = items.filter((a) => !a.read);
  const venueName = (id: number | null) => (id ? (me?.venues.find((v) => v.id === id)?.shortName ?? "Venue") : "Whole group");

  const toggle = (id: number, read: boolean) => {
    setOpen(open === id ? null : id);
    if (!read) mark.mutate({ ids: [id] });
  };

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
      <ScreenHeader
        title="Announcements"
        eyebrow="Team Hub"
        right={q.data?.canEdit ? <Button small variant="ink" icon="add" onPress={() => router.push(webHref("/announcements") as never)} accessibilityLabel="New announcement">New</Button> : undefined}
      />
      {q.isLoading ? (
        <Loading full />
      ) : q.error ? (
        <View style={{ padding: 16 }}>
          <ErrorNote message={errMessage(q.error)} onRetry={() => q.refetch()} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 48 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isLoading} onRefresh={() => q.refetch()} tintColor={C.primary} colors={[C.primary]} />}
        >
          {unread.length > 1 ? (
            <Pressable accessibilityRole="button" onPress={() => mark.mutate({ ids: unread.map((a) => a.id) })} style={{ alignSelf: "flex-end", paddingVertical: 4 }}>
              <Text style={[s.hint, { fontFamily: Fonts.sansSemi, color: C.primary }]}>Mark all {unread.length} as read</Text>
            </Pressable>
          ) : null}
          {items.length === 0 ? (
            <Card>
              <Empty icon="megaphone-outline" title="No announcements yet" body="News from head office and your venue shows here." />
            </Card>
          ) : (
            items.map((a, i) => {
              const isOpen = open === a.id;
              return (
                <Reveal key={a.id} i={i}>
                  <Card onPress={() => toggle(a.id, a.read)} accessibilityLabel={`${a.title}${a.read ? "" : ", unread"}`} style={a.pinned ? { borderColor: C.gold, borderWidth: 1 } : undefined}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      {!a.read ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary }} accessibilityLabel="Unread" /> : null}
                      {a.pinned ? <Pill tone="gold" icon="pin">Pinned</Pill> : null}
                      <Pill tone={a.venueId ? "mute" : "navy"}>{venueName(a.venueId)}</Pill>
                      <Text style={[s.hint, { marginLeft: "auto" }]}>{dateOf(a.createdAt)}</Text>
                    </View>
                    <Text style={{ fontFamily: Fonts.display, fontSize: 23, lineHeight: 27, color: C.foreground, marginTop: 8 }}>{a.title}</Text>
                    <Text selectable style={[s.body, { color: isOpen ? C.foreground : C.mutedForeground, marginTop: 4 }]} numberOfLines={isOpen ? undefined : 3}>
                      {a.body}
                    </Text>
                    <View style={{ flexDirection: "row", alignItems: "center", marginTop: 10, gap: 6 }}>
                      <Text style={[s.hint, { flex: 1 }]}>{a.author ? `From ${a.author}` : ""}</Text>
                      <Ionicons name={isOpen ? "chevron-up" : "chevron-down"} size={16} color="#B5A893" />
                    </View>
                  </Card>
                </Reveal>
              );
            })
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
