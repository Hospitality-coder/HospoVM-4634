import { useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useQueryClient } from "@tanstack/react-query";
import { orpc } from "@/lib/api";
import { signOut } from "@/lib/auth";
import { Fonts } from "@/constants/theme";
import { Button, C, s } from "@/components/ui";

/** Shown when the group's OT Group workspace isn't active. No payment options in the app. */
export default function Unavailable() {
  const qc = useQueryClient();
  const [checking, setChecking] = useState(false);
  const retry = async () => {
    setChecking(true);
    await qc.invalidateQueries({ queryKey: orpc.me.key() }).catch(() => {});
    setChecking(false);
  };
  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={{ flex: 1, backgroundColor: C.ink, padding: 28, justifyContent: "center" }}>
      <StatusBar style="light" />
      <View style={{ alignItems: "center", gap: 14 }}>
        <Image source={require("@/assets/emblem.png")} style={{ width: 72, height: 71, opacity: 0.9 }} contentFit="contain" accessibilityLabel="OT Group emblem" />
        <Text style={{ fontFamily: Fonts.display, fontSize: 32, color: C.paper, textAlign: "center" }}>OT Group is paused</Text>
        <Text style={[s.body, { color: "#B9AC9B", textAlign: "center", maxWidth: 300 }]}>
          Your group&apos;s workspace isn&apos;t active at the moment, so shifts, chat and checklists are unavailable. Please contact your administrator.
        </Text>
      </View>
      <View style={{ gap: 10, marginTop: 32 }}>
        <Button onPress={retry} loading={checking} icon="refresh">
          Check again
        </Button>
        <Button variant="ghost" onPress={() => signOut()} style={{ borderColor: "transparent" }}>
          <Text style={{ color: C.paper }}>Sign out</Text>
        </Button>
      </View>
    </SafeAreaView>
  );
}
