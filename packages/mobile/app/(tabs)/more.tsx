import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { Fonts } from "@/constants/theme";
import { can, useMe, type Me } from "@/queries/me";
import { useAnnouncements } from "@/queries/announcements";
import { signOut } from "@/lib/auth";
import { webHref } from "@/lib/links";
import { Avatar, C, Card, Divider, Eyebrow, Loading, Pill, Reveal, Row, TabHeading, s } from "@/components/ui";

type Icon = keyof typeof Ionicons.glyphMap;
type Item = { label: string; icon: Icon; href: string; module?: string; level?: "view" | "edit"; admin?: boolean; notStaff?: boolean; native?: boolean; sub?: string };

/** Same areas as the website's sidebar. Native screens open directly; the rest open the website in-app. */
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Overview",
    items: [
      { label: "Group Dashboard", icon: "grid-outline", href: "/", module: "dashboard", notStaff: true },
      { label: "Sales & Revenue", icon: "cash-outline", href: "/sales", module: "sales" },
    ],
  },
  {
    title: "People",
    items: [
      { label: "Roster", icon: "calendar-outline", href: "/roster", module: "roster", level: "edit", sub: "Build & publish shifts" },
      { label: "Staff & Progress", icon: "people-outline", href: "/staff", module: "staff" },
      { label: "Onboarding Tracker", icon: "git-branch-outline", href: "/onboarding/review", module: "onboarding" },
      { label: "Training", icon: "school-outline", href: "/training", module: "training" },
      { label: "Compliance", icon: "shield-checkmark-outline", href: "/compliance", module: "compliance" },
    ],
  },
  {
    title: "Operations",
    items: [
      { label: "Inventory & Stock", icon: "cube-outline", href: "/inventory", module: "inventory" },
      { label: "Manage checklists", icon: "list-outline", href: "/checklists", module: "checklists", level: "edit", sub: "Templates & history" },
      { label: "Functions & Events", icon: "sparkles-outline", href: "/events", module: "events" },
    ],
  },
  {
    title: "Team Hub",
    items: [
      { label: "Announcements", icon: "megaphone-outline", href: "/announcements", module: "announcements", native: true },
      { label: "Procedures & SOPs", icon: "book-outline", href: "/procedures", module: "procedures" },
    ],
  },
  {
    title: "Admin",
    items: [
      { label: "Users & Access", icon: "person-add-outline", href: "/admin/users", admin: true },
      { label: "Onboarding Builder", icon: "construct-outline", href: "/admin/onboarding", admin: true },
      { label: "Group Settings", icon: "settings-outline", href: "/admin/settings", admin: true },
      { label: "Integrations", icon: "extension-puzzle-outline", href: "/admin/integrations", module: "integrations" },
    ],
  },
];

function visible(me: Me, i: Item) {
  const enabled = me.modulesEnabled as Record<string, boolean>;
  if (i.admin) return me.role === "admin";
  if (i.notStaff && me.role === "staff") return false;
  if (!i.module) return true;
  if (enabled[i.module] === false) return false;
  return can(me, i.module, i.level ?? "view");
}

export default function More() {
  const me = useMe().data;
  const ann = useAnnouncements(!!me && can(me, "announcements"));
  const unread = ann.data?.items.filter((a) => !a.read).length ?? 0;

  if (!me) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
        <Loading full />
      </SafeAreaView>
    );
  }

  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => visible(me, i)) })).filter((g) => g.items.length);
  if (me.onboarding) {
    groups.unshift({ title: "My journey", items: [{ label: me.onboardingLocked ? "My onboarding" : "My journey", icon: "trail-sign-outline", href: "/onboarding" }] });
  }

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
      <TabHeading eyebrow={me.workspace.name} title="More" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 18 }}>
        <Reveal>
          <Card onPress={() => router.push("/account")} accessibilityLabel="My account" style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Avatar name={me.name} color={me.avatarColor} size={48} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: Fonts.display, fontSize: 22, color: C.foreground }} numberOfLines={1}>{me.name}</Text>
              <Text style={s.hint} numberOfLines={1}>
                {me.position || me.role} · Phone, alerts, password
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#B5A893" />
          </Card>
        </Reveal>

        {groups.map((g, gi) => (
          <Reveal key={g.title} i={gi + 1}>
            <Eyebrow>{g.title}</Eyebrow>
            <Card style={{ padding: 0, marginTop: 8 }}>
              {g.items.map((i, ii) => (
                <View key={i.href + i.label}>
                  {ii ? <Divider /> : null}
                  <Row
                    icon={i.icon}
                    title={i.label}
                    subtitle={i.sub}
                    right={i.native && unread ? <Pill tone="red">{`${unread} new`}</Pill> : undefined}
                    onPress={() => router.push((i.native ? i.href : webHref(i.href)) as never)}
                  />
                </View>
              ))}
            </Card>
          </Reveal>
        ))}

        <Reveal i={groups.length + 1}>
          <Card style={{ padding: 0 }}>
            <Row icon="help-buoy-outline" title="Help & support" onPress={() => router.push(webHref("/support") as never)} />
            <Divider />
            <Row icon="shield-outline" title="Privacy" onPress={() => router.push(webHref("/privacy") as never)} />
            <Divider />
            <Row icon="log-out-outline" title="Sign out" tint={C.destructive} chevron={false} onPress={() => signOut()} />
          </Card>
        </Reveal>
        <Text style={[s.hint, { textAlign: "center" }]}>OT Group {Constants.expoConfig?.version ?? ""} · Oriental Teahouse Group</Text>
      </ScrollView>
    </SafeAreaView>
  );
}
