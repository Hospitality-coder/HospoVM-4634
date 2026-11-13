import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Fonts } from "@/constants/theme";
import { useMe } from "@/queries/me";
import { useSaveRun, useTodayChecklists } from "@/queries/checklists";
import { errMessage } from "@/lib/api";
import { dayLabel, time12 } from "@/lib/format";
import { webHref } from "@/lib/links";
import { Button, C, Card, Empty, ErrorNote, Loading, Pill, Reveal, TabHeading, s } from "@/components/ui";

type Answer = "yes" | "no" | "na";
type Today = NonNullable<ReturnType<typeof useTodayChecklists>["data"]>;
type List = Today["items"][number];

export default function Checklists() {
  const me = useMe().data;
  const venues = me?.venues ?? [];
  const [picked, setVenueId] = useState<number | null>(null);
  const venueId = picked ?? venues[0]?.id ?? null;

  const q = useTodayChecklists(venueId);
  const lists = (q.data?.items ?? []).filter((c) => c.active);
  const [open, setOpen] = useState<number | null>(null);

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
      <TabHeading
        eyebrow={q.data ? dayLabel(q.data.date) : "Today"}
        title="Checklists"
        right={q.data?.canEdit ? <Button small variant="outline" icon="create-outline" onPress={() => router.push(webHref("/checklists") as never)}>Manage</Button> : undefined}
      />
      {venues.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 12 }} style={{ flexGrow: 0 }}>
          {venues.map((v) => {
            const on = v.id === venueId;
            return (
              <Pressable
                key={v.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setVenueId(v.id)}
                style={{ paddingHorizontal: 14, height: 34, borderRadius: 17, justifyContent: "center", backgroundColor: on ? C.ink : C.card, borderWidth: 0.5, borderColor: on ? C.ink : C.border }}
              >
                <Text style={{ fontFamily: Fonts.sansMedium, fontSize: 13, color: on ? C.paper : C.foreground }}>{v.shortName || v.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {!venueId ? (
        <Empty icon="storefront-outline" title="No venue yet" body="Your administrator hasn't added you to a venue." />
      ) : q.isLoading ? (
        <Loading full label="Loading today's checklists…" />
      ) : q.error ? (
        <View style={{ padding: 16 }}>
          <ErrorNote message={errMessage(q.error)} onRetry={() => q.refetch()} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 12 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isLoading} onRefresh={() => q.refetch()} tintColor={C.primary} colors={[C.primary]} />}
        >
          {lists.length === 0 ? (
            <Card>
              <Empty icon="checkbox-outline" title="No checklists today" body="Opening, closing and cleaning checklists show here when your manager sets them up." />
            </Card>
          ) : (
            lists.map((c, i) => (
              <Reveal key={c.id} i={i}>
                <ChecklistCard c={c} venueId={venueId} open={open === c.id} onToggle={() => setOpen(open === c.id ? null : c.id)} />
              </Reveal>
            ))
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function ChecklistCard({ c, venueId, open, onToggle }: { c: List; venueId: number; open: boolean; onToggle: () => void }) {
  const save = useSaveRun(venueId);
  const answers = (c.run?.answers ?? {}) as Record<string, Answer>;
  const submitted = c.run?.status === "submitted";
  const answered = c.items.filter((it) => answers[it.id]).length;
  const total = c.items.length;
  const all = answered === total;
  const [error, setError] = useState("");

  const setAnswer = (itemId: string, a: Answer) => {
    if (submitted) return;
    Haptics.selectionAsync().catch(() => {});
    const next = { ...answers, [itemId]: answers[itemId] === a ? undefined : a };
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v)) as Record<string, Answer>;
    setError("");
    save.mutate({ checklistId: c.id, venueId, answers: clean, submit: false }, { onError: (e) => setError(errMessage(e)) });
  };

  const submit = () => {
    setError("");
    save.mutate(
      { checklistId: c.id, venueId, answers, submit: true },
      {
        onSuccess: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
        onError: (e) => setError(errMessage(e)),
      },
    );
  };

  // Group items under their section headings, keeping the manager's order.
  const sections: { name: string; items: List["items"] }[] = [];
  c.items.forEach((it) => {
    const name = it.section ?? "";
    const last = sections[sections.length - 1];
    if (last && last.name === name) last.items.push(it);
    else sections.push({ name, items: [it] });
  });

  return (
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${c.name}, ${answered} of ${total} answered`} onPress={onToggle} style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: Fonts.display, fontSize: 23, lineHeight: 27, color: C.foreground }}>{c.name}</Text>
            <Text style={s.hint}>Due by {time12(c.dueTime)}</Text>
          </View>
          {submitted ? <Pill tone="jade" icon="checkmark">Signed off</Pill> : answered ? <Pill tone="amber">In progress</Pill> : <Pill tone="mute">To do</Pill>}
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color="#B5A893" />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: "#EBE3D4", overflow: "hidden" }}>
            <View style={{ width: `${total ? (answered / total) * 100 : 0}%`, height: 6, backgroundColor: submitted ? C.jade : C.gold }} />
          </View>
          <Text style={[s.hint, { fontFamily: Fonts.sansMedium }]}>{answered}/{total}</Text>
        </View>
        {submitted && c.run?.by ? <Text style={s.hint}>Signed off by {c.run.by}</Text> : null}
      </Pressable>

      {open ? (
        <View style={{ borderTopWidth: 0.5, borderTopColor: C.border }}>
          {sections.map((sec, si) => (
            <View key={`${sec.name}-${si}`}>
              {sec.name ? <Text style={[s.eyebrow, { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }]}>{sec.name}</Text> : null}
              {sec.items.map((it) => (
                <View key={it.id} style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 8 }}>
                  <Text style={[s.body, answers[it.id] === "yes" && { color: C.mutedForeground }]}>{it.text}</Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Choice label="Yes" icon="checkmark" on={answers[it.id] === "yes"} tone={C.jade} disabled={submitted} onPress={() => setAnswer(it.id, "yes")} />
                    <Choice label="No" icon="close" on={answers[it.id] === "no"} tone={C.primary} disabled={submitted} onPress={() => setAnswer(it.id, "no")} />
                    <Choice label="N/A" on={answers[it.id] === "na"} tone="#6B5F53" disabled={submitted} onPress={() => setAnswer(it.id, "na")} />
                  </View>
                </View>
              ))}
            </View>
          ))}
          <View style={{ padding: 16, gap: 8 }}>
            {error ? <ErrorNote message={error} /> : null}
            {submitted ? (
              <Text style={[s.hint, { textAlign: "center" }]}>Signed off for today.</Text>
            ) : (
              <>
                <Button onPress={submit} disabled={!all} loading={save.isPending && save.variables?.submit} icon="paper-plane-outline">
                  Sign off
                </Button>
                {!all ? <Text style={[s.hint, { textAlign: "center" }]}>Answer all {total} items to sign off. Your answers save as you go.</Text> : null}
              </>
            )}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

function Choice({ label, icon, on, tone, onPress, disabled }: { label: string; icon?: keyof typeof Ionicons.glyphMap; on: boolean; tone: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on, disabled: !!disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", gap: 4, height: 34, paddingHorizontal: 12, borderRadius: 10,
        backgroundColor: on ? tone : "#F3ECDF", borderWidth: 1, borderColor: on ? tone : C.border, opacity: pressed ? 0.75 : disabled && !on ? 0.5 : 1,
      })}
    >
      {icon ? <Ionicons name={icon} size={15} color={on ? "#FFFCF6" : tone} /> : null}
      <Text style={{ fontFamily: Fonts.sansMedium, fontSize: 13, color: on ? "#FFFCF6" : C.foreground }}>{label}</Text>
    </Pressable>
  );
}
