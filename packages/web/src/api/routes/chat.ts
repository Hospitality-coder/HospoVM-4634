import { z } from "zod";
import { and, eq, gt, desc, inArray } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import { chatGroups, chatMembers, messages, user, profiles } from "../database/schema";
import { need, can, type Me } from "../lib/permissions";

async function assertMember(me: Me, groupId: number) {
  if (me.role === "admin") return;
  const [m] = await db.select().from(chatMembers).where(and(eq(chatMembers.groupId, groupId), eq(chatMembers.userId, me.id)));
  if (!m) throw new ORPCError("FORBIDDEN", { message: "You're not in this group." });
}

export const chat = {
  groups: member.handler(async ({ context }) => {
    const me = context.me;
    need(me, "chat", "view");
    const all = await db.select().from(chatGroups);
    const mem = await db.select().from(chatMembers);
    const mine = me.role === "admin" ? all : all.filter((g) => mem.some((m) => m.groupId === g.id && m.userId === me.id));
    const out = [];
    for (const g of mine) {
      const [last] = await db
        .select({ body: messages.body, createdAt: messages.createdAt, name: user.name })
        .from(messages).innerJoin(user, eq(user.id, messages.userId))
        .where(eq(messages.groupId, g.id)).orderBy(desc(messages.id)).limit(1);
      out.push({ ...g, members: mem.filter((m) => m.groupId === g.id).map((m) => m.userId), last: last ?? null });
    }
    return {
      canManage: can(me, "chat", "edit"),
      groups: out.sort((a, b) => (b.last?.createdAt?.getTime() ?? 0) - (a.last?.createdAt?.getTime() ?? 0)),
    };
  }),

  messages: member
    .input(z.object({ groupId: z.number(), afterId: z.number().optional() }))
    .handler(async ({ context, input }) => {
      need(context.me, "chat", "view");
      await assertMember(context.me, input.groupId);
      const conds = [eq(messages.groupId, input.groupId)];
      if (input.afterId) conds.push(gt(messages.id, input.afterId));
      const rows = await db
        .select({ m: messages, name: user.name, avatarColor: profiles.avatarColor, position: profiles.position })
        .from(messages).innerJoin(user, eq(user.id, messages.userId)).innerJoin(profiles, eq(profiles.userId, messages.userId))
        .where(and(...conds)).orderBy(desc(messages.id)).limit(200);
      return rows.reverse().map((r) => ({ ...r.m, name: r.name, avatarColor: r.avatarColor, position: r.position, mine: r.m.userId === context.me.id }));
    }),

  send: member.input(z.object({ groupId: z.number(), body: z.string().min(1).max(4000) })).handler(async ({ context, input }) => {
    need(context.me, "chat", "view");
    await assertMember(context.me, input.groupId);
    const [row] = await db.insert(messages).values({ groupId: input.groupId, userId: context.me.id, body: input.body.trim() }).returning();
    return row;
  }),

  saveGroup: member
    .input(z.object({ id: z.number().optional(), name: z.string().min(1), description: z.string().nullish(), color: z.string().default("#D7261E"), memberIds: z.array(z.string()) }))
    .handler(async ({ context, input }) => {
      need(context.me, "chat", "edit");
      const { id, memberIds, ...rest } = input;
      let gid = id;
      if (gid) await db.update(chatGroups).set(rest).where(eq(chatGroups.id, gid));
      else gid = (await db.insert(chatGroups).values({ ...rest, createdBy: context.me.id }).returning())[0].id;
      const ids = [...new Set([...memberIds, context.me.id])];
      await db.delete(chatMembers).where(eq(chatMembers.groupId, gid));
      const valid = ids.length ? await db.select({ id: user.id }).from(user).where(inArray(user.id, ids)) : [];
      if (valid.length) await db.insert(chatMembers).values(valid.map((u) => ({ groupId: gid as number, userId: u.id })));
      return { id: gid };
    }),

  deleteGroup: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "chat", "edit");
    await db.delete(chatGroups).where(eq(chatGroups.id, input.id));
    return { ok: true };
  }),

  people: member.handler(async ({ context }) => {
    need(context.me, "chat", "edit");
    return db
      .select({ id: user.id, name: user.name, position: profiles.position, avatarColor: profiles.avatarColor })
      .from(user).innerJoin(profiles, eq(profiles.userId, user.id)).where(eq(profiles.active, true));
  }),
};
