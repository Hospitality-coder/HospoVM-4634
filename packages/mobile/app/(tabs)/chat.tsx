import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Fonts } from "@/constants/theme";
import { useChatGroups } from "@/queries/chat";
import { errMessage } from "@/lib/api";
import { when } from "@/lib/format";
import { webHref } from "@/lib/links";
import { Button, C, Empty, ErrorNote, Loading, Reveal, TabHeading, s } from "@/components/ui";

export default function ChatList() {
  const q = useChatGroups();
  const groups = (q.data?.groups ?? [])
    .filter((g) => g.isMember)
    .sort((a, b) => +new Date(b.last?.createdAt ?? 0) - +new Date(a.last?.createdAt ?? 0));

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
      <TabHeading
        eyebrow="Team Hub"
        title="Team chat"
        right={q.data?.canManage ? <Button small variant="outline" icon="settings-outline" onPress={() => router.push(webHref("/chat") as never)}>Manage</Button> : undefined}
      />
      {q.isLoading ? (
        <Loading full label="Loading your groups…" />
      ) : q.error ? (
        <View style={{ padding: 16 }}>
          <ErrorNote message={errMessage(q.error)} onRetry={() => q.refetch()} />
        </View>
      ) : (
        <FlatList
          data={groups}
          keyExtractor={(g) => String(g.id)}
          refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isLoading} onRefresh={() => q.refetch()} tintColor={C.primary} colors={[C.primary]} />}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 10 }}
          ListEmptyComponent={<Empty icon="chatbubbles-outline" title="No chat groups yet" body="Your manager adds you to your venue's groups." />}
          renderItem={({ item: g, index }) => (
            <Reveal i={index}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${g.name}`}
                onPress={() => router.push(`/chat/${g.id}`)}
                style={({ pressed }) => [
                  { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: C.card, borderRadius: 16, padding: 14, borderWidth: 0.5, borderColor: C.border },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: g.color, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontFamily: Fonts.displayBold, fontSize: 22, color: "#FFFCF6" }}>{g.name.replace(/^[^A-Za-z0-9]+/, "")[0]?.toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text style={[s.body, { fontFamily: Fonts.sansSemi, flexShrink: 1 }]} numberOfLines={1}>{g.name}</Text>
                    {g.muted ? <Ionicons name="notifications-off-outline" size={14} color={C.mutedForeground} accessibilityLabel="Alerts off" /> : null}
                  </View>
                  <Text style={[s.hint, { marginTop: 2 }]} numberOfLines={1}>
                    {g.last ? `${g.last.name.split(" ")[0]}: ${g.last.body}` : "No messages yet · say hello"}
                  </Text>
                </View>
                {g.last ? <Text style={[s.hint, { alignSelf: "flex-start" }]}>{when(g.last.createdAt)}</Text> : null}
              </Pressable>
            </Reveal>
          )}
        />
      )}
    </SafeAreaView>
  );
}
