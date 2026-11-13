import { FlatList, Linking, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { Fonts } from "@/constants/theme";
import { useChatGroups, useMembers } from "@/queries/chat";
import { errMessage } from "@/lib/api";
import { Avatar, C, Empty, ErrorNote, IconButton, Loading, Pill, ScreenHeader, s } from "@/components/ui";

export default function Members() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const groupId = Number(id);
  const group = useChatGroups().data?.groups.find((g) => g.id === groupId);
  const q = useMembers(groupId);

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
      <ScreenHeader title="Members" eyebrow={group?.name ?? "Team chat"} />
      {q.isLoading ? (
        <Loading full />
      ) : q.error ? (
        <View style={{ padding: 16 }}>
          <ErrorNote message={errMessage(q.error)} onRetry={() => q.refetch()} />
        </View>
      ) : (
        <FlatList
          data={q.data}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}
          ListEmptyComponent={<Empty icon="people-outline" title="No members" />}
          ListHeaderComponent={<Text style={[s.hint, { marginBottom: 6 }]}>Tap the phone to call a teammate. Numbers are only shared with people in your groups.</Text>}
          renderItem={({ item: m }) => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.card, borderRadius: 14, padding: 12, borderWidth: 0.5, borderColor: C.border }}>
              <Avatar name={m.name} color={m.avatarColor} size={42} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text style={[s.body, { fontFamily: Fonts.sansSemi }]} numberOfLines={1}>
                  {m.name}
                  {m.me ? <Text style={{ color: C.mutedForeground, fontFamily: Fonts.sans }}> (you)</Text> : null}
                </Text>
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  {m.position ? <Pill tone="mute">{m.position}</Pill> : null}
                  {m.muted ? <Pill tone="amber" icon="notifications-off-outline">Muted</Pill> : m.alerts ? <Pill tone="jade" icon="notifications-outline">Alerts on</Pill> : <Pill tone="mute">No alerts</Pill>}
                </View>
              </View>
              {m.phone && !m.me ? (
                <IconButton icon="call" color={C.jade} label={`Call ${m.name}`} onPress={() => Linking.openURL(`tel:${m.phone!.replace(/[^\d+]/g, "")}`)} />
              ) : null}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}
