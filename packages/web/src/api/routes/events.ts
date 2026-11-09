import { z } from "zod";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import { events as ev } from "../database/schema";
import { need, can, scopeVenues } from "../lib/permissions";

const eventZ = z.object({
  id: z.number().optional(),
  venueId: z.number(),
  title: z.string().min(1),
  type: z.enum(["function", "event", "private"]),
  date: z.string(),
  start: z.string(),
  end: z.string(),
  guests: z.number().min(0),
  area: z.string().nullish(),
  notes: z.string().nullish(),
  contactName: z.string().nullish(),
  contactPhone: z.string().nullish(),
  value: z.number().nullish(),
});

export const events = {
  range: member
    .input(z.object({ venueId: z.number().nullish(), from: z.string(), to: z.string() }))
    .handler(async ({ context, input }) => {
      const me = context.me;
      need(me, "events", "view");
      const ids = scopeVenues(me, input.venueId ?? null);
      const rows = await db.select().from(ev).where(and(inArray(ev.venueId, ids.length ? ids : [-1]), gte(ev.date, input.from), lte(ev.date, input.to)));
      const editor = can(me, "events", "edit");
      const money = editor && can(me, "sales", "view");
      return {
        canEdit: editor,
        items: rows
          .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
          .map(({ contactName, contactPhone, value, ...e }) => ({
            ...e,
            contactName: editor ? contactName : null,
            contactPhone: editor ? contactPhone : null,
            value: money ? value : null,
          })),
      };
    }),

  save: member.input(eventZ).handler(async ({ context, input }) => {
    need(context.me, "events", "edit");
    scopeVenues(context.me, input.venueId);
    const { id, ...rest } = input;
    const data = { ...rest, area: rest.area ?? null, notes: rest.notes ?? null, contactName: rest.contactName ?? null, contactPhone: rest.contactPhone ?? null, value: rest.value ?? null };
    if (id) {
      const [cur] = await db.select().from(ev).where(eq(ev.id, id));
      if (!cur) throw new ORPCError("NOT_FOUND");
      scopeVenues(context.me, cur.venueId);
      if (!can(context.me, "sales", "view")) data.value = cur.value;
      await db.update(ev).set(data).where(eq(ev.id, id));
    } else {
      if (!can(context.me, "sales", "view")) data.value = null;
      await db.insert(ev).values(data);
    }
    return { ok: true };
  }),

  remove: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "events", "edit");
    const [cur] = await db.select().from(ev).where(eq(ev.id, input.id));
    if (!cur) throw new ORPCError("NOT_FOUND");
    scopeVenues(context.me, cur.venueId);
    await db.delete(ev).where(eq(ev.id, input.id));
    return { ok: true };
  }),
};
