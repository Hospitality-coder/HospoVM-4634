import { z } from "zod";
import { and, desc, eq, ne } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { authed } from "../middleware/auth";
import { db } from "../database";
import {
  account as accountTable, accountDeletions, chatGroups, chatMembers, devicePushTokens, profiles, pushSubscriptions, session, user,
} from "../database/schema";
import { auth } from "../auth";
import { isValidPhone, tidyPhone } from "../../shared/phone";
import { INTERNAL_EMAIL_DOMAIN, publicEmail } from "../../shared/identity";

/** The signed-in person's own account: phone number, connected devices, chat alert preferences. */
export const account = {
  get: authed.handler(async ({ context }) => {
    const me = context.me;
    const [p] = await db.select({ phone: profiles.phone }).from(profiles).where(eq(profiles.userId, me.id));
    const devices = await db
      .select({ id: pushSubscriptions.id, endpoint: pushSubscriptions.endpoint, device: pushSubscriptions.device, createdAt: pushSubscriptions.createdAt, lastUsedAt: pushSubscriptions.lastUsedAt })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, me.id))
      .orderBy(desc(pushSubscriptions.id));
    const apps = await db
      .select({ id: devicePushTokens.id, device: devicePushTokens.device, platform: devicePushTokens.platform, createdAt: devicePushTokens.createdAt, lastUsedAt: devicePushTokens.lastUsedAt })
      .from(devicePushTokens)
      .where(eq(devicePushTokens.userId, me.id))
      .orderBy(desc(devicePushTokens.id));
    const groups = await db
      .select({ id: chatGroups.id, name: chatGroups.name, color: chatGroups.color, muted: chatMembers.muted })
      .from(chatMembers)
      .innerJoin(chatGroups, eq(chatGroups.id, chatMembers.groupId))
      .where(eq(chatMembers.userId, me.id));
    return {
      name: me.name,
      email: publicEmail(me.email),
      role: me.role,
      position: me.position,
      phone: p?.phone ?? null,
      devices,
      apps,
      groups: groups.sort((a, b) => a.name.localeCompare(b.name)),
    };
  }),

  setPhone: authed.input(z.object({ phone: z.string().max(30) })).handler(async ({ context, input }) => {
    const phone = tidyPhone(input.phone);
    if (phone && !isValidPhone(phone)) throw new ORPCError("BAD_REQUEST", { message: "That doesn't look like a phone number — e.g. 0412 345 678." });
    await db.update(profiles).set({ phone: phone || null }).where(eq(profiles.userId, context.me.id));
    return { ok: true, phone: phone || null };
  }),

  /** Disconnect one of your own devices from phone alerts. */
  removeDevice: authed.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.id, input.id), eq(pushSubscriptions.userId, context.me.id)));
    return { ok: true };
  }),

  /** Disconnect one of your phones running the OT Group app. */
  removeAppDevice: authed.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    await db.delete(devicePushTokens).where(and(eq(devicePushTokens.id, input.id), eq(devicePushTokens.userId, context.me.id)));
    return { ok: true };
  }),

  /**
   * Self-service account deletion (App Store 5.1.1(v) / Google Play requirement).
   * Removes sign-in, sessions, phone, email and every device, and deactivates the person.
   * Work records (past shifts, checklists) stay for the business; an admin can purge the rest.
   */
  deleteMe: authed.input(z.object({ password: z.string().min(1) })).handler(async ({ context, input }) => {
    const me = context.me;
    const [cred] = await db.select().from(accountTable).where(and(eq(accountTable.userId, me.id), eq(accountTable.providerId, "credential")));
    const ctx = await auth.$context;
    const ok = cred?.password ? await ctx.password.verify({ hash: cred.password, password: input.password }) : false;
    if (!ok) throw new ORPCError("BAD_REQUEST", { message: "That password isn't right." });
    if (me.role === "admin") {
      const others = await db
        .select({ id: profiles.userId })
        .from(profiles)
        .where(and(eq(profiles.role, "admin"), eq(profiles.active, true), ne(profiles.userId, me.id)));
      if (!others.length) throw new ORPCError("BAD_REQUEST", { message: "You're the only administrator. Make someone else an admin before deleting your account." });
    }
    const id = me.id;
    await db.insert(accountDeletions).values({ userId: id, deletedName: me.name }).onConflictDoNothing();
    await db.delete(session).where(eq(session.userId, id));
    await db.delete(accountTable).where(eq(accountTable.userId, id));
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, id));
    await db.delete(devicePushTokens).where(eq(devicePushTokens.userId, id));
    await db.delete(chatMembers).where(eq(chatMembers.userId, id));
    await db.update(profiles).set({ phone: null, active: false, mustChangePassword: false }).where(eq(profiles.userId, id));
    await db
      .update(user)
      .set({ email: `deleted-${id}@${INTERNAL_EMAIL_DOMAIN}`, username: `deleted-${id}`, displayUsername: null, image: null })
      .where(eq(user.id, id));
    return { ok: true };
  }),
};
