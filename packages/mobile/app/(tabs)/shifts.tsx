import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Fonts } from "@/constants/theme";
import { can, useMe } from "@/queries/me";
import { useMyShifts } from "@/queries/roster";
import { errMessage } from "@/lib/api";
import { dayLabel, hours, shortDate, time12 } from "@/lib/format";
import { webHref } from "@/lib/links";
import { Body, Button, C, Card, Empty, ErrorNote, Loading, Pill, Reveal, TabHeading, s } from "@/components/ui";

export default function Shifts() {
  const me = useMe().data;
  const q = useMyShifts();
  const list = q.data ?? [];
  const total = list.reduce((n, x) => n + x.hours, 0);
  const venueName = (id: number) => me?.venues.find((v) => v.id === id)?.name ?? "Venue";

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
      <TabHeading
        eyebrow="Next two weeks"
        title="My shifts"
        right={me && can(me, "roster") ? <Button small variant="outline" icon="calendar-outline" onPress={() => router.push(webHref("/roster") as never)}>Roster</Button> : undefined}
      />
      {q.isLoading ? (
        <Loading full label="Loading your shifts…" />
      ) : q.error ? (
        <View style={{ padding: 16 }}>
          <ErrorNote message={errMessage(q.error)} onRetry={() => q.refetch()} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 10 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isLoading} onRefresh={() => q.refetch()} tintColor={C.primary} colors={[C.primary]} />}
        >
          {list.length ? (
            <Reveal>
              <View style={{ flexDirection: "row", gap: 10, marginBottom: 4 }}>
                <Stat label="Shifts" value={String(list.length)} />
                <Stat label="Hours" value={hours(total)} />
              </View>
            </Reveal>
          ) : null}
          {list.length === 0 ? (
            <Card>
              <Empty icon="calendar-outline" title="No published shifts" body="When your manager publishes the roster, your shifts for the next two weeks show here." />
            </Card>
          ) : (
            list.map((x, i) => {
              const label = dayLabel(x.date);
              const soon = label === "Today" || label === "Tomorrow";
              return (
                <Reveal key={x.id} i={i + 1}>
                  <Card dark={i === 0} style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
                    <View style={{ width: 54, alignItems: "center", paddingVertical: 4, borderRadius: 12, backgroundColor: i === 0 ? "#2A221B" : "#F3ECDF" }}>
                      <Text style={[s.eyebrow, { color: i === 0 ? C.gold : C.mutedForeground }]}>{shortDate(x.date).split(" ")[0]}</Text>
                      <Text style={{ fontFamily: Fonts.displayBold, fontSize: 28, lineHeight: 32, color: i === 0 ? C.paper : C.foreground }}>{x.date.slice(8).replace(/^0/, "")}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Text style={[s.label, { color: i === 0 ? "#B9AC9B" : C.mutedForeground }]}>{soon ? label : shortDate(x.date)}</Text>
                        {i === 0 ? <Pill tone="red">Next</Pill> : null}
                      </View>
                      <Text style={{ fontFamily: Fonts.sansSemi, fontSize: 18, color: i === 0 ? C.paper : C.foreground }}>
                        {time12(x.start)} – {time12(x.end)}
                      </Text>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                        <Ionicons name="location-outline" size={13} color={i === 0 ? C.gold : C.mutedForeground} />
                        <Text style={[s.hint, i === 0 && { color: "#B9AC9B" }]}>{venueName(x.venueId)}</Text>
                        {x.station ? <Pill tone={i === 0 ? "gold" : "mute"}>{x.station}</Pill> : null}
                      </View>
                      {x.notes ? <Body style={{ fontSize: 13, color: i === 0 ? "#D8CCBC" : C.mutedForeground }}>{x.notes}</Body> : null}
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={{ fontFamily: Fonts.sansSemi, color: i === 0 ? C.paper : C.foreground }}>{hours(x.hours)}</Text>
                      {x.breakMins ? <Text style={[s.hint, i === 0 && { color: "#9C8F80" }]}>{x.breakMins}m break</Text> : null}
                    </View>
                  </Card>
                </Reveal>
              );
            })
          )}
          <Text style={[s.hint, { textAlign: "center", marginTop: 8 }]}>Can&apos;t make a shift? Let your manager know in team chat.</Text>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.card, borderRadius: 14, padding: 12, borderWidth: 0.5, borderColor: C.border }}>
      <Text style={s.eyebrow}>{label}</Text>
      <Text style={{ fontFamily: Fonts.displayBold, fontSize: 28, color: C.foreground, marginTop: 2 }}>{value}</Text>
    </View>
  );
}
