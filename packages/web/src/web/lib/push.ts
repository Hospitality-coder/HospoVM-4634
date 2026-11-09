/** Browser side of Web Push: service worker registration + subscription helpers. */

export type PushSupport = "ok" | "unsupported" | "iframe" | "ios-install";

export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const inIframe = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

export function pushSupport(): PushSupport {
  if (inIframe()) return "iframe";
  if (isIOS() && !isStandalone()) return "ios-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  return "ok";
}

export function permission(): NotificationPermission | "unsupported" {
  return "Notification" in window ? Notification.permission : "unsupported";
}

let reg: Promise<ServiceWorkerRegistration> | null = null;
export function registerSW() {
  if (!("serviceWorker" in navigator)) return null;
  reg ??= navigator.serviceWorker.register("/sw.js", { scope: "/" }).then(() => navigator.serviceWorker.ready);
  return reg;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const r = await registerSW();
  return r ? r.pushManager.getSubscription() : null;
}

function keyToBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export type SubJSON = { endpoint: string; keys: { p256dh: string; auth: string }; device?: string };

export function toJSON(sub: PushSubscription): SubJSON {
  const j = sub.toJSON();
  return { endpoint: j.endpoint ?? sub.endpoint, keys: { p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" }, device: deviceLabel() };
}

export function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Device";
  const br = /Edg\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Safari/.test(ua) ? "Safari" : "Browser";
  return `${os} · ${br}`;
}

/** Asks permission (must run from a tap) and creates a push subscription. */
export async function subscribe(publicKey: string): Promise<SubJSON> {
  const p = await Notification.requestPermission();
  if (p !== "granted") throw new Error(p === "denied" ? "Notifications are blocked for this site. Allow them in your browser or phone settings." : "Notifications weren't allowed.");
  const r = await registerSW();
  if (!r) throw new Error("This browser can't receive notifications.");
  const existing = await r.pushManager.getSubscription();
  const sub = existing ?? (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) }));
  return toJSON(sub);
}

export async function unsubscribeLocal(): Promise<string | null> {
  const sub = await currentSubscription();
  if (!sub) return null;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  return endpoint;
}
