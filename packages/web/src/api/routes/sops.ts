import { z } from "zod";
import { eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import { sopChannels, sopDocs, user } from "../database/schema";
import { need, can, type Me } from "../lib/permissions";

const seesManagerOnly = (me: Me) => me.role !== "staff";

export const sops = {
  channels: member.handler(async ({ context }) => {
    const me = context.me;
    need(me, "procedures", "view");
    const chs = (await db.select().from(sopChannels)).filter((c) => !c.managersOnly || seesManagerOnly(me));
    const docs = await db.select({ id: sopDocs.id, channelId: sopDocs.channelId }).from(sopDocs);
    return {
      canEdit: can(me, "procedures", "edit"),
      channels: chs.sort((a, b) => a.sortOrder - b.sortOrder).map((c) => ({ ...c, docs: docs.filter((d) => d.channelId === c.id).length })),
    };
  }),

  docs: member.input(z.object({ channelId: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "procedures", "view");
    const [ch] = await db.select().from(sopChannels).where(eq(sopChannels.id, input.channelId));
    if (!ch || (ch.managersOnly && !seesManagerOnly(context.me))) throw new ORPCError("NOT_FOUND");
    const rows = await db
      .select({ d: sopDocs, author: user.name })
      .from(sopDocs)
      .leftJoin(user, eq(user.id, sopDocs.authorId))
      .where(eq(sopDocs.channelId, input.channelId));
    return rows.map((r) => ({ ...r.d, author: r.author })).sort((a, b) => a.title.localeCompare(b.title));
  }),

  saveChannel: member
    .input(z.object({ id: z.number().optional(), name: z.string().min(1), description: z.string().nullish(), icon: z.string().default("book"), managersOnly: z.boolean().default(false) }))
    .handler(async ({ context, input }) => {
      need(context.me, "procedures", "edit");
      const { id, ...rest } = input;
      if (id) await db.update(sopChannels).set(rest).where(eq(sopChannels.id, id));
      else {
        const n = (await db.select().from(sopChannels)).length;
        await db.insert(sopChannels).values({ ...rest, sortOrder: n });
      }
      return { ok: true };
    }),

  deleteChannel: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "procedures", "edit");
    await db.delete(sopChannels).where(eq(sopChannels.id, input.id));
    return { ok: true };
  }),

  saveDoc: member
    .input(z.object({ id: z.number().optional(), channelId: z.number(), title: z.string().min(1), body: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      need(context.me, "procedures", "edit");
      const { id, ...rest } = input;
      if (id) await db.update(sopDocs).set({ ...rest, authorId: context.me.id, updatedAt: new Date() }).where(eq(sopDocs.id, id));
      else await db.insert(sopDocs).values({ ...rest, authorId: context.me.id });
      return { ok: true };
    }),

  deleteDoc: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "procedures", "edit");
    await db.delete(sopDocs).where(eq(sopDocs.id, input.id));
    return { ok: true };
  }),
};
