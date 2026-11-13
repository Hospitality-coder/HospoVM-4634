import { forwardRef, useImperativeHandle, useRef } from "react";
import { Linking } from "react-native";
import { WebView } from "react-native-webview";
import { API_URL } from "@/lib/api";
import type { SiteViewHandle, SiteViewProps } from "./site-view.types";

/**
 * The OT Group website inside the phone app (react-native-webview). Before each page loads we
 * flag "app mode" and hand over the sign-in token, so the page is already signed in and hides
 * its own sidebar, top bar and billing. Links to other websites open in the phone's browser.
 */
export const SiteView = forwardRef<SiteViewHandle, SiteViewProps>(function SiteView(
  { path, token, onMessage, onState, onUrl },
  ref,
) {
  const web = useRef<WebView>(null);
  useImperativeHandle(ref, () => ({
    goBack: () => web.current?.goBack(),
    reload: () => web.current?.reload(),
  }));

  const boot = `
    window.__OTG_APP__ = true;
    try { ${token ? `localStorage.setItem("otg_bearer", ${JSON.stringify(token)});` : ""} sessionStorage.setItem("otg_app_mode", "app"); } catch (e) {}
    true;
  `;
  const hash = token ? `#otg-app=${encodeURIComponent(token)}` : "";
  const origin = API_URL.replace(/^(https?:\/\/[^/]+).*$/, "$1");

  const external = (url: string) => {
    if (url.startsWith(origin) || url.startsWith("about:") || url.startsWith("blob:") || url.startsWith("data:")) return false;
    Linking.openURL(url).catch(() => {});
    return true;
  };

  return (
    <WebView
      ref={web}
      source={{ uri: `${API_URL}${path}${hash}` }}
      injectedJavaScriptBeforeContentLoaded={boot}
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={(req) => !external(req.url)}
      setSupportMultipleWindows={false}
      onOpenWindow={(e) => external(e.nativeEvent.targetUrl)}
      onMessage={(e) => onMessage(e.nativeEvent.data)}
      onLoadStart={() => onState({ loading: true, error: null })}
      onLoadEnd={() => onState({ loading: false })}
      onError={(e) => onState({ loading: false, error: e.nativeEvent.description || "The page didn't load." })}
      onHttpError={(e) => e.nativeEvent.statusCode >= 500 && onState({ loading: false, error: `The server returned an error (${e.nativeEvent.statusCode}).` })}
      onNavigationStateChange={(n) => onUrl(n.url.replace(origin, "") || "/", n.canGoBack)}
      allowsBackForwardNavigationGestures
      pullToRefreshEnabled
      domStorageEnabled
      javaScriptEnabled
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction
      decelerationRate="normal"
      style={{ flex: 1, backgroundColor: "#F4EEE3" }}
      containerStyle={{ backgroundColor: "#F4EEE3" }}
      applicationNameForUserAgent="OTGroupApp/1.0"
    />
  );
});
