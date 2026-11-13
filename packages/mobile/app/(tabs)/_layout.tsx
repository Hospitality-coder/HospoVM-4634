import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Fonts } from "@/constants/theme";
import { C } from "@/components/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { can, useMe } from "@/queries/me";

type Icon = keyof typeof Ionicons.glyphMap;
const icon = (on: Icon, off: Icon) =>
  function TabIcon({ color, focused }: { color: string; focused: boolean }) {
    return <Ionicons name={focused ? on : off} size={23} color={color} />;
  };

export default function TabLayout() {
  const me = useMe().data;
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 8);
  // Tabs follow the person's access, like the website's sidebar. While loading, show them all.
  const show = (mod: string) => !me || can(me, mod);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.primary,
        tabBarInactiveTintColor: "#8F8273",
        tabBarLabelStyle: { fontFamily: Fonts.sansMedium, fontSize: 11, lineHeight: 15, marginTop: 2 },
        tabBarStyle: { backgroundColor: "#FFFCF6", borderTopColor: C.border, height: 60 + bottom, paddingTop: 4, paddingBottom: bottom },
        sceneStyle: { backgroundColor: C.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon("home", "home-outline") }} />
      <Tabs.Screen name="chat" options={{ title: "Chat", href: show("chat") ? undefined : null, tabBarIcon: icon("chatbubbles", "chatbubbles-outline") }} />
      <Tabs.Screen name="shifts" options={{ title: "Shifts", href: show("roster") ? undefined : null, tabBarIcon: icon("calendar", "calendar-outline") }} />
      <Tabs.Screen name="checklists" options={{ title: "Checklists", href: show("checklists") ? undefined : null, tabBarIcon: icon("checkbox", "checkbox-outline") }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon("grid", "grid-outline") }} />
    </Tabs>
  );
}
