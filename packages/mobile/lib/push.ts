import { Platform } from "react-native";
import { useEffect } from "react";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { router } from "expo-router";
import { client } from "./api";
import { hrefForWebPath } from "./links";

/**
 * Real phone notifications for chat messages and announcements, through the Expo push service
 * (APNs on iPhone, Firebase Cloud Messaging on Android). The server stores this phone's
 * Expo push token against the signed-in person (push.registerApp).
 */
const native = Platform.OS === "ios" || Platform.OS === "android";

/** The chat group open on screen — its alerts are not shown as a banner. */
let activeChat: number | null = null;
export function setActiveChat(id: number | null) {
  activeChat = id;
}

let myToken: string | null = null;

if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      const tag = (n.request.content.data as { tag?: string } | null)?.tag;
      const hide = activeChat != null && tag === `chat-${activeChat}`;
      return { shouldShowBanner: !hide, shouldShowList: !hide, shouldPlaySound: !hide, shouldSetBadge: false };
    },
  });
}

export type PushState = "granted" | "denied" | "undetermined" | "unavailable";

export async function pushPermission(): Promise<PushState> {
  if (!native || !Device.isDevice) return "unavailable";
  const { status } = await Notifications.getPermissionsAsync();
  return status === "granted" ? "granted" : status === "denied" ? "denied" : "undetermined";
}

async function channels() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("chat", {
    name: "Chat messages",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
    vibrationPattern: [0, 200, 120, 200],
    lightColor: "#D7261E",
  });
  await Notifications.setNotificationChannelAsync("announcements", {
    name: "Announcements",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
    lightColor: "#B8924A",
  });
}

/** Ask permission (first time only) and register this phone for the signed-in person. */
export async function registerPush(ask = true): Promise<PushState> {
  if (!native || !Device.isDevice) return "unavailable";
  await channels();
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && ask) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return status === "denied" ? "denied" : "undetermined";
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  const projectId = extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return "unavailable";
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  myToken = data;
  const model = Device.modelName ?? (Platform.OS === "ios" ? "iPhone" : "Android phone");
  await client.push.registerApp({ token: data, platform: Platform.OS as "ios" | "android", device: `${model} · OT Group app` });
  return "granted";
}

/** On sign-out, so a shared phone stops getting the last person's alerts. */
export async function unregisterPush() {
  if (!myToken) return;
  const t = myToken;
  myToken = null;
  await client.push.unregisterApp({ token: t });
}

const handled = new Set<string>();

function openFromNotification(r: Notifications.NotificationResponse | null) {
  if (!r) return;
  const id = r.notification.request.identifier;
  if (handled.has(id)) return;
  handled.add(id);
  const url = (r.notification.request.content.data as { url?: string } | null)?.url;
  if (typeof url === "string" && url.startsWith("/")) router.push(hrefForWebPath(url) as never);
}

/** Tapping a notification opens the right chat or announcement (also from a cold start). */
export function useNotificationTaps(enabled: boolean) {
  useEffect(() => {
    if (!native || !enabled) return;
    Notifications.getLastNotificationResponseAsync().then(openFromNotification).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(openFromNotification);
    return () => sub.remove();
  }, [enabled]);
}
