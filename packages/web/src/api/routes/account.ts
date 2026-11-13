import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { authed } from "../middleware/auth";
import { db } from "../database";
import { chatGroups, chatMembers, profiles, pushSubscriptions } from "../database/schema";
import { isValidPhone, tidyPhone } from "../../shared/phone";
import { publicEmail } from "../../shared/identity";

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
};
