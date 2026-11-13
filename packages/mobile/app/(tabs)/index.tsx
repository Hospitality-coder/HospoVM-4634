import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { Fonts } from "@/constants/theme";
import { can, useMe } from "@/queries/me";
import { useMyShifts } from "@/queries/roster";
import { useAnnouncements } from "@/queries/announcements";
import { useChatGroups } from "@/queries/chat";
import { useTodayChecklists } from "@/queries/checklists";
import { webHref } from "@/lib/links";
import { errMessage } from "@/lib/api";
import { dayLabel, greeting, hours, time12, toDate, when } from "@/lib/format";
import { Avatar, Body, C, Card, ErrorNote, Eyebrow, Loading, Pill, Reveal, s } from "@/components/ui";

export default function Home() {
  const meQ = useMe();
  const me = meQ.data;
  const venue = me?.venues[0] ?? null;
  const shifts = useMyShifts(!!me && can(me, "roster"));
  const ann = useAnnouncements(!!me && can(me, "announcements"));
  const chats = useChatGroups(!!me && can(me, "chat"));
  const lists = useTodayChecklists(me && can(me, "checklists") ? (venue?.id ?? null) : null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([meQ.refetch(), shifts.refetch(), ann.refetch(), chats.refetch(), lists.refetch()].map((p) => p.catch(() => null)));
    setRefreshing(false);
  };

  if (meQ.isLoading || !me) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
        {meQ.error ? <View style={{ padding: 20 }}><ErrorNote message={errMessage(meQ.error)} onRetry={() => meQ.refetch()} /></View> : <Loading full />}
      </SafeAreaView>
    );
  }

  const first = me.name.split(" ")[0];
  const next = shifts.data?.[0];
  const unread = ann.data?.items.filter((a) => !a.read) ?? [];
  const latest = unread[0] ?? ann.data?.items[0];
  const recent = (chats.data?.groups ?? [])
    .filter((g) => g.isMember && g.last)
    .sort((a, b) => +toDate(b.last!.createdAt) - +toDate(a.last!.createdAt))
    .slice(0, 3);
  const active = (lists.data?.items ?? []).filter((c) => c.active);
  const doneCount = active.filter((c) => c.run?.status === "submitted").length;
  const nextList = active.find((c) => c.run?.status !== "submitted");

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.primary} colors={[C.primary]} />}
      >
        {/* Greeting */}
        <Reveal style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18, gap: 14 }}>
          <View style={{ flex: 1 }}>
            <Eyebrow>{venue ? me.venues.map((v) => v.shortName || v.name).join(" · ") : "Oriental Teahouse Group"}</Eyebrow>
            <Text style={[s.title, { marginTop: 6 }]}>
              {greeting()},{"\n"}
              {first}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="My account" onPress={() => router.push("/account")}>
            <Avatar name={me.name} color={me.avatarColor} size={46} />
          </Pressable>
        </Reveal>

        <View style={{ paddingHorizontal: 16, gap: 14 }}>
          {me.onboardingLocked ? (
            <Reveal i={1}>
              <Card dark onPress={() => router.push(webHref("/onboarding") as never)} accessibilityLabel="Continue my onboarding">
                <Eyebrow color={C.gold}>Getting started</Eyebrow>
                <Text style={{ fontFamily: Fonts.display, fontSize: 26, color: C.paper, marginTop: 6 }}>Finish your onboarding</Text>
                <Body style={{ color: "#B9AC9B", marginTop: 4 }}>A few steps to complete before everything unlocks.</Body>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 }}>
                  <Text style={{ fontFamily: Fonts.sansSemi, color: C.paper }}>Continue</Text>
                  <Ionicons name="arrow-forward" size={16} color={C.paper} />
                </View>
              </Card>
            </Reveal>
          ) : null}

          {/* Next shift */}
          {can(me, "roster") ? (
            <Reveal i={1}>
              <Card dark onPress={() => router.push("/shifts")} accessibilityLabel="My shifts" style={{ padding: 18, overflow: "hidden" }}>
                <Image source={require("@/assets/emblem.png")} style={{ position: "absolute", right: -26, bottom: -30, width: 150, height: 148, opacity: 0.07 }} contentFit="contain" />
                <Eyebrow color={C.gold}>Next shift</Eyebrow>
                {shifts.isLoading ? (
                  <Body style={{ color: "#B9AC9B", marginTop: 10 }}>Loading your shifts…</Body>
                ) : shifts.error ? (
                  <Body style={{ color: "#F2B8AE", marginTop: 10 }}>{errMessage(shifts.error)}</Body>
                ) : next ? (
                  <>
                    <Text style={{ fontFamily: Fonts.display, fontSize: 30, lineHeight: 34, color: C.paper, marginTop: 8 }}>{dayLabel(next.date)}</Text>
                    <Text style={{ fontFamily: Fonts.sansSemi, fontSize: 18, color: C.paper, marginTop: 2 }}>
                      {time12(next.start)} – {time12(next.end)}
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
                      <Pill tone="gold" icon="location-outline">{me.venues.find((v) => v.id === next.venueId)?.name ?? "Venue"}</Pill>
                      {next.station ? <Pill tone="mute">{next.station}</Pill> : null}
                      <Pill tone="mute">{hours(next.hours)}</Pill>
                    </View>
                    {(shifts.data?.length ?? 0) > 1 ? (
                      <Text style={[s.hint, { color: "#9C8F80", marginTop: 12 }]}>+{shifts.data!.length - 1} more in the next two weeks</Text>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Text style={{ fontFamily: Fonts.display, fontSize: 26, color: C.paper, marginTop: 8 }}>No shifts yet</Text>
                    <Body style={{ color: "#B9AC9B", marginTop: 2 }}>Nothing published for the next two weeks.</Body>
                  </>
                )}
              </Card>
            </Reveal>
          ) : null}

          {/* Announcements */}
          {can(me, "announcements") ? (
            <Reveal i={2}>
              <Card onPress={() => router.push("/announcements")} accessibilityLabel="Announcements">
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Ionicons name="megaphone-outline" size={18} color={C.primary} />
                  <Text style={[s.label, { flex: 1 }]}>Announcements</Text>
                  {unread.length ? <Pill tone="red">{`${unread.length} new`}</Pill> : null}
                  <Ionicons name="chevron-forward" size={18} color="#B5A893" />
                </View>
                {ann.isLoading ? (
                  <Body muted style={{ marginTop: 8 }}>Loading…</Body>
                ) : latest ? (
                  <View style={{ marginTop: 10 }}>
                    <Text style={{ fontFamily: Fonts.display, fontSize: 22, lineHeight: 26, color: C.foreground }} numberOfLines={2}>{latest.title}</Text>
                    <Body muted numberOfLines={2} style={{ marginTop: 2 }}>{latest.body}</Body>
                  </View>
                ) : (
                  <Body muted style={{ marginTop: 8 }}>You&apos;re all caught up.</Body>
                )}
              </Card>
            </Reveal>
          ) : null}

          {/* Checklists */}
          {can(me, "checklists") && venue ? (
            <Reveal i={3}>
              <Card onPress={() => router.push("/checklists")} accessibilityLabel="Today's checklists">
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Ionicons name="checkbox-outline" size={18} color={C.jade} />
                  <Text style={[s.label, { flex: 1 }]}>Today&apos;s checklists · {venue.shortName || venue.name}</Text>
                  <Ionicons name="chevron-forward" size={18} color="#B5A893" />
                </View>
                {lists.isLoading ? (
                  <Body muted style={{ marginTop: 8 }}>Loading…</Body>
                ) : active.length ? (
                  <>
                    <View style={{ height: 6, borderRadius: 3, backgroundColor: "#EBE3D4", marginTop: 12, overflow: "hidden" }}>
                      <View style={{ width: `${(doneCount / active.length) * 100}%`, height: 6, backgroundColor: C.jade }} />
                    </View>
                    <Body muted style={{ marginTop: 8 }}>
                      {doneCount} of {active.length} signed off{nextList ? ` · next: ${nextList.name} by ${time12(nextList.dueTime)}` : " · all done"}
                    </Body>
                  </>
                ) : (
                  <Body muted style={{ marginTop: 8 }}>No checklists for today.</Body>
                )}
              </Card>
            </Reveal>
          ) : null}

          {/* Recent chat */}
          {can(me, "chat") ? (
            <Reveal i={4}>
              <Card style={{ padding: 0 }}>
                <Pressable accessibilityRole="button" onPress={() => router.push("/chat")} style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 16, paddingBottom: 8 }}>
                  <Ionicons name="chatbubbles-outline" size={18} color={C.navy} />
                  <Text style={[s.label, { flex: 1 }]}>Team chat</Text>
                  <Ionicons name="chevron-forward" size={18} color="#B5A893" />
                </Pressable>
                {chats.isLoading ? (
                  <Body muted style={{ padding: 16, paddingTop: 0 }}>Loading…</Body>
                ) : recent.length ? (
                  recent.map((g) => (
                    <Pressable
                      key={g.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${g.name}`}
                      onPress={() => router.push(`/chat/${g.id}`)}
                      style={({ pressed }) => [{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 10, alignItems: "center" }, pressed && { backgroundColor: "#F3ECDF" }]}
                    >
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: g.color }} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[s.body, { fontFamily: Fonts.sansMedium }]} numberOfLines={1}>{g.name}</Text>
                        <Text style={s.hint} numberOfLines={1}>
                          {g.last!.name.split(" ")[0]}: {g.last!.body}
                        </Text>
                      </View>
                      <Text style={s.hint}>{when(g.last!.createdAt)}</Text>
                    </Pressable>
                  ))
                ) : (
                  <Body muted style={{ padding: 16, paddingTop: 0 }}>No messages yet.</Body>
                )}
                <View style={{ height: 8 }} />
              </Card>
            </Reveal>
          ) : null}

          {/* Shortcuts */}
          <Reveal i={5} style={{ flexDirection: "row", gap: 10 }}>
            {can(me, "training") ? <Shortcut icon="school-outline" label="Training" path="/training" /> : null}
            {can(me, "procedures") ? <Shortcut icon="book-outline" label="Procedures" path="/procedures" /> : null}
            {can(me, "compliance") ? <Shortcut icon="shield-checkmark-outline" label="Certificates" path="/compliance" /> : null}
          </Reveal>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Shortcut({ icon, label, path }: { icon: keyof typeof Ionicons.glyphMap; label: string; path: string }) {
  return (
    <Card onPress={() => router.push(webHref(path) as never)} accessibilityLabel={label} style={{ flex: 1, alignItems: "center", paddingVertical: 14, paddingHorizontal: 8, gap: 6 }}>
      <Ionicons name={icon} size={22} color={C.foreground} />
      <Text style={[s.label, { fontSize: 12 }]}>{label}</Text>
    </Card>
  );
}
