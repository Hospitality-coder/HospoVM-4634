import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Platform, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { SiteView } from "@/components/site-view";
import type { SiteViewHandle } from "@/components/site-view.types";
import { useToken } from "@/lib/session";
import { signOut } from "@/lib/auth";
import { hrefForWebPath, titleForWebPath } from "@/lib/links";
import { Button, C, Empty, IconButton, ScreenHeader } from "@/components/ui";

/** Any website screen that the app doesn't show natively — already signed in, no sidebar. */
export default function WebScreen() {
  const { path: raw } = useLocalSearchParams<{ path?: string }>();
  const start = typeof raw === "string" && raw.startsWith("/") ? raw : "/";
  const token = useToken() ?? null;
  const view = useRef<SiteViewHandle>(null);
  const [current, setCurrent] = useState(start);
  const [canBack, setCanBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(0);
  const insets = useSafeAreaInsets();

  const back = useCallback(() => {
    if (canBack && Platform.OS !== "web") {
      view.current?.goBack();
      return true;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/");
    return true;
  }, [canBack]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", back);
    return () => sub.remove();
  }, [back]);

  const onMessage = useCallback((data: string) => {
    let msg: { otg?: boolean; type?: string; path?: string } | null = null;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (!msg?.otg) return;
    if (msg.type === "signout") signOut();
    else if (msg.type === "navigate" && typeof msg.path === "string") router.navigate(hrefForWebPath(msg.path) as never);
  }, []);

  const onState = useCallback((st: { loading: boolean; error?: string | null }) => {
    setLoading(st.loading);
    if (st.error !== undefined) setError(st.error);
  }, []);

  const onUrl = useCallback((p: string, can: boolean) => {
    setCurrent(p.split("#")[0] || "/");
    setCanBack(can);
  }, []);

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: C.background }}>
      <ScreenHeader
        title={titleForWebPath(current)}
        eyebrow="OT Group"
        onBack={back}
        right={
          <View style={{ width: 40, alignItems: "center" }}>
            {loading && !error ? (
              <ActivityIndicator size="small" color={C.primary} />
            ) : (
              <IconButton icon="refresh" label="Reload" onPress={() => { setError(null); view.current?.reload(); }} />
            )}
          </View>
        }
      />
      {error ? (
        <View style={{ flex: 1, justifyContent: "center", padding: 24 }}>
          <Empty
            icon="cloud-offline-outline"
            title="This page didn't load"
            body={`${error} Check your connection and try again.`}
            action={
              <Button small icon="refresh" style={{ marginTop: 8 }} onPress={() => { setError(null); setKey((k) => k + 1); }}>
                Retry
              </Button>
            }
          />
        </View>
      ) : (
        <View style={{ flex: 1, paddingBottom: insets.bottom, backgroundColor: "#F4EEE3" }}>
          <SiteView key={key} ref={view} path={start} token={token} onMessage={onMessage} onState={onState} onUrl={onUrl} />
        </View>
      )}
    </SafeAreaView>
  );
}
