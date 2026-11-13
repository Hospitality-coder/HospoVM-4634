/**
 * "App mode": the website running inside the OT Group phone app (App Store / Google Play).
 *
 * The native app opens the less-used screens (admin, stock, training…) in a WebView. Before the
 * page loads it sets `window.__OTG_APP__ = true` and writes the sign-in token into localStorage,
 * so the page is already signed in. In the Runable web preview (an iframe on another origin)
 * the same hand-off arrives in the URL hash as `#otg-app=<token>`.
 *
 * In app mode the website hides its own sidebar, top bar, browser-notification prompts and
 * everything to do with billing, and hands links to screens the app shows natively back to it.
 */
const FLAG = "otg_app_mode";

declare global {
  interface Window {
    __OTG_APP__?: boolean;
    ReactNativeWebView?: { postMessage: (msg: string) => void };
  }
}

function detect(): boolean {
  if (typeof window === "undefined") return false;
  const m = window.location.hash.match(/otg-app=([^&]+)/);
  if (m) {
    try {
      localStorage.setItem("otg_bearer", decodeURIComponent(m[1]));
      sessionStorage.setItem(FLAG, "iframe");
    } catch {
      /* storage unavailable */
    }
    history.replaceState(null, "", window.location.pathname + window.location.search);
    return true;
  }
  if (window.__OTG_APP__) return true;
  try {
    return !!sessionStorage.getItem(FLAG);
  } catch {
    return false;
  }
}

export const inApp = detect();

/** Screens the phone app shows natively — links to them are handed back to the app. */
const NATIVE_ROUTES = ["/", "/chat", "/account", "/announcements", "/checklists", "/login", "/billing"];

export function isNativeRoute(path: string) {
  const p = path.split(/[?#]/)[0];
  return NATIVE_ROUTES.some((r) => (r === "/" ? p === "/" : p === r || p.startsWith(r + "/")));
}

export type AppMessage =
  | { type: "navigate"; path: string }
  | { type: "signout" }
  | { type: "title"; title: string };

export function postToApp(msg: AppMessage) {
  const json = JSON.stringify({ otg: true, ...msg });
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(json);
  else if (window.parent !== window) window.parent.postMessage(json, "*");
}

/** Intercept clicks on in-site links that point at native screens. Returns a cleanup. */
export function interceptNativeLinks(): () => void {
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0) return;
    const a = (e.target as HTMLElement | null)?.closest?.("a");
    const href = a?.getAttribute("href");
    if (!href || !href.startsWith("/") || href.startsWith("//")) return;
    if (!isNativeRoute(href)) return;
    e.preventDefault();
    e.stopPropagation();
    postToApp({ type: "navigate", path: href });
  };
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}
