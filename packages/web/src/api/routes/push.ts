import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { authed } from "../middleware/auth";
import { db } from "../database";
import { pushSubscriptions } from "../database/schema";
import { pushConfigured, sendPush, vapidPublicKey } from "../lib/push";

export const push = {
  /** VAPID public key + how many devices this user has registered. */
  status: authed.handler(async ({ context }) => {
    const subs = await db.select({ endpoint: pushSubscriptions.endpoint }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, context.me.id));
    return { configured: pushConfigured, publicKey: vapidPublicKey(), endpoints: subs.map((s) => s.endpoint) };
  }),

  subscribe: authed
    .input(z.object({ endpoint: z.string().url(), keys: z.object({ p256dh: z.string(), auth: z.string() }), device: z.string().max(200).optional() }))
    .handler(async ({ context, input }) => {
      await db
        .insert(pushSubscriptions)
        .values({ userId: context.me.id, endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth, device: input.device ?? null })
        .onConflictDoUpdate({
          target: pushSubscriptions.endpoint,
          set: { userId: context.me.id, p256dh: input.keys.p256dh, auth: input.keys.auth, device: input.device ?? null },
        });
      return { ok: true };
    }),

  unsubscribe: authed.input(z.object({ endpoint: z.string() })).handler(async ({ context, input }) => {
    await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, context.me.id), eq(pushSubscriptions.endpoint, input.endpoint)));
    return { ok: true };
  }),

  /** Sends a test notification to the caller's own devices. */
  test: authed.handler(async ({ context }) => {
    return sendPush([context.me.id], {
      title: "Notifications are on",
      body: `Thanks ${context.me.name.split(" ")[0]} — you'll get a notification here for published rosters, new announcements and chat messages.`,
      url: "/announcements",
      tag: "otg-test",
    });
  }),
};
