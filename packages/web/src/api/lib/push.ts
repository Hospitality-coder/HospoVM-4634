import webpush from "web-push";
import { eq, inArray } from "drizzle-orm";
import { db } from "../database";
import { pushSubscriptions } from "../database/schema";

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

/** Sends to every registered device of the given users. Dead subscriptions are pruned. */
export async function sendPush(userIds: string[], payload: PushPayload) {
  if (!pushConfigured || !userIds.length) return { sent: 0, failed: 0, devices: 0 };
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
