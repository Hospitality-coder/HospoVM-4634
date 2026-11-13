import webpush from "web-push";
import { eq, inArray } from "drizzle-orm";
import { db } from "../database";
import { devicePushTokens, pushSubscriptions } from "../database/schema";

const PUBLIC = process.env.VAPID_PUBLIC_KEY ?? "";
const PRIVATE = process.env.VAPID_PRIVATE_KEY ?? "";
const SUBJECT = process.env.VAPID_SUBJECT ?? "mailto:admin@orientalteahouse.com.au";

export const pushConfigured = Boolean(PUBLIC && PRIVATE);
if (pushConfigured) webpush.setVapidDetails(SUBJECT, PUBLIC, PRIVATE);

export const vapidPublicKey = () => PUBLIC;

export type PushPayload = {
  title: string;
  body: string;
  /** In-app path opened when the notification is tapped. */
  url?: string;
  /** Same tag replaces an older notification instead of stacking. */
  tag?: string;
};

/** Sends to every registered device of the given users — browsers (Web Push) and the
 * OT Group phone app (Expo push → APNs / FCM). Dead subscriptions and tokens are pruned. */
export async function sendPush(userIds: string[], payload: PushPayload) {
  if (!userIds.length) return { sent: 0, failed: 0, devices: 0 };
  const [web, app] = await Promise.all([sendWebPush(userIds, payload), sendAppPush(userIds, payload)]);
  return { sent: web.sent + app.sent, failed: web.failed + app.failed, devices: web.devices + app.devices };
}

async function sendWebPush(userIds: string[], payload: PushPayload) {
  if (!pushConfigured) return { sent: 0, failed: 0, devices: 0 };
  const subs = await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, userIds));
  const body = JSON.stringify({ ...payload, body: payload.body.slice(0, 240) });
  let sent = 0;
  let failed = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 60 * 60 * 24, urgency: "high" });
        sent++;
        await db.update(pushSubscriptions).set({ lastUsedAt: new Date() }).where(eq(pushSubscriptions.id, s.id));
      } catch (e) {
        failed++;
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
        else console.error("[push] send failed", code, (e as Error).message);
      }
    }),
  );
  return { sent, failed, devices: subs.length };
}

const EXPO_PUSH_URL = process.env.EXPO_PUSH_URL ?? "https://exp.host/--/api/v2/push/send";

type ExpoTicket = { status: "ok" | "error"; message?: string; details?: { error?: string } };

/** Expo push service — the app registers an ExponentPushToken[…] per phone. */
async function sendAppPush(userIds: string[], payload: PushPayload) {
  const tokens = await db.select().from(devicePushTokens).where(inArray(devicePushTokens.userId, userIds));
  if (!tokens.length) return { sent: 0, failed: 0, devices: 0 };
  const channelId = payload.tag?.startsWith("chat-") ? "chat" : "announcements";
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < tokens.length; i += 100) {
    const batch = tokens.slice(i, i + 100);
    const messages = batch.map((t) => ({
      to: t.token,
      title: payload.title,
      body: payload.body.slice(0, 240),
      data: { url: payload.url ?? "/", tag: payload.tag ?? null },
      sound: "default",
      priority: "high",
      channelId,
      ttl: 60 * 60 * 24,
    }));
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          ...(process.env.EXPO_ACCESS_TOKEN ? { authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
        },
        body: JSON.stringify(messages),
      });
      const json = (await res.json().catch(() => ({}))) as { data?: ExpoTicket[]; errors?: unknown };
      if (!res.ok || !Array.isArray(json.data)) {
        failed += batch.length;
        console.error("[push] expo send failed", res.status, JSON.stringify(json).slice(0, 300));
        continue;
      }
      await Promise.all(
        json.data.map(async (ticket, idx) => {
          const t = batch[idx];
          if (!t) return;
          if (ticket.status === "ok") {
            sent++;
            await db.update(devicePushTokens).set({ lastUsedAt: new Date() }).where(eq(devicePushTokens.id, t.id));
          } else {
            failed++;
            if (ticket.details?.error === "DeviceNotRegistered") await db.delete(devicePushTokens).where(eq(devicePushTokens.id, t.id));
            else console.error("[push] expo ticket error", ticket.details?.error, ticket.message);
          }
        }),
      );
    } catch (e) {
      failed += batch.length;
      console.error("[push] expo send failed", (e as Error).message);
    }
  }
  return { sent, failed, devices: tokens.length };
}
