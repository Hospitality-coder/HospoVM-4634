import { z } from "zod";
import { and, eq, gte, lte, inArray } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import { shifts, user, profiles, userVenues, leaveRequests } from "../database/schema";
import { DUTIES } from "../../shared/roster-duty";
import { leaveTypeLabel } from "../../shared/leave";
import { need, can, scopeVenues } from "../lib/permissions";
import { addDays, shiftHours, weekStart as ws, today } from "../lib/dates";

const shiftZ = z.object({
  venueId: z.number(),
  userId: z.string(),
  date: z.string(),
  start: z.string().regex(/^\d\d:\d\d$/),
  end: z.string().regex(/^\d\d:\d\d$/),
  breakMins: z.number().min(0).default(30),
  station: z.string().min(1),
  notes: z.string().nullish(),
  duty: z.enum(DUTIES).nullish(),
});

export const roster = {
  week: member
    .input(z.object({ venueId: z.number(), weekStart: z.string().optional() }))
    .handler(async ({ context, input }) => {
      const me = context.me;
      need(me, "roster", "view");
      scopeVenues(me, input.venueId);
      const start = ws(input.weekStart ?? today());
      const end = addDays(start, 6);
      const editor = can(me, "roster", "edit");
      const showCost = can(me, "wages", "view");

      const staffRows = await db
        .select({ id: user.id, name: user.name, position: profiles.position, department: profiles.department, avatarColor: profiles.avatarColor, hourlyRate: profiles.hourlyRate, active: profiles.active })
        .from(userVenues)
        .innerJoin(user, eq(user.id, userVenues.userId))
        .innerJoin(profiles, eq(profiles.userId, user.id))
        .where(eq(userVenues.venueId, input.venueId));

      const conds = [eq(shifts.venueId, input.venueId), gte(shifts.date, start), lte(shifts.date, end)];
      if (!editor) conds.push(eq(shifts.published, true));
      const rows = await db.select().from(shifts).where(and(...conds));
      const rate = new Map(staffRows.map((s) => [s.id, s.hourlyRate]));

      const list = rows.map((s) => {
        const hours = shiftHours(s.start, s.end, s.breakMins);
        return { ...s, hours, cost: showCost ? hours * (rate.get(s.userId) ?? 0) : null };
      });
      const totals = {
        hours: list.reduce((a, s) => a + s.hours, 0),
        cost: showCost ? list.reduce((a, s) => a + (s.cost ?? 0), 0) : null,
        unpublished: list.filter((s) => !s.published).length,
      };
      // Leave overlapping this week — editors plan cover around it.
      const staffIds = staffRows.map((s) => s.id);
      const leave =
        editor && staffIds.length
          ? (
              await db
                .select()
                .from(leaveRequests)
                .where(and(inArray(leaveRequests.userId, staffIds), inArray(leaveRequests.status, ["pending", "approved"]), lte(leaveRequests.startDate, end), gte(leaveRequests.endDate, start)))
            ).map((l) => ({ id: l.id, userId: l.userId, startDate: l.startDate, endDate: l.endDate, type: l.type, typeLabel: leaveTypeLabel(l.type, l.label), status: l.status }))
          : [];
      return {
        weekStart: start,
        days: Array.from({ length: 7 }, (_, i) => addDays(start, i)),
        staff: staffRows
          .filter((s) => s.active)
          .map(({ hourlyRate, ...s }) => ({ ...s, hourlyRate: showCost ? hourlyRate : null })),
        shifts: list,
        totals,
        leave,
        canEdit: editor,
      };
    }),

  mine: member.handler(async ({ context }) => {
    need(context.me, "roster", "view");
    const from = today();
    const rows = await db
      .select()
      .from(shifts)
      .where(and(eq(shifts.userId, context.me.id), eq(shifts.published, true), gte(shifts.date, from), lte(shifts.date, addDays(from, 13))));
    return rows.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).map((s) => ({ ...s, hours: shiftHours(s.start, s.end, s.breakMins) }));
  }),

  create: member.input(shiftZ).handler(async ({ context, input }) => {
    need(context.me, "roster", "edit");
    scopeVenues(context.me, input.venueId);
    const [row] = await db.insert(shifts).values({ ...input, published: false }).returning();
    return row;
  }),

  update: member.input(shiftZ.extend({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "roster", "edit");
    scopeVenues(context.me, input.venueId);
    const { id, ...rest } = input;
    await db.update(shifts).set({ ...rest, published: false }).where(eq(shifts.id, id));
    return { ok: true };
  }),

  remove: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "roster", "edit");
    const [s] = await db.select().from(shifts).where(eq(shifts.id, input.id));
    if (!s) throw new ORPCError("NOT_FOUND");
    scopeVenues(context.me, s.venueId);
    await db.delete(shifts).where(eq(shifts.id, input.id));
    return { ok: true };
  }),

  publish: member
    .input(z.object({ venueId: z.number(), weekStart: z.string() }))
    .handler(async ({ context, input }) => {
      need(context.me, "roster", "edit");
      scopeVenues(context.me, input.venueId);
      await db
        .update(shifts)
        .set({ published: true })
        .where(and(eq(shifts.venueId, input.venueId), gte(shifts.date, input.weekStart), lte(shifts.date, addDays(input.weekStart, 6))));
      return { ok: true };
    }),

  copyPrevious: member
    .input(z.object({ venueId: z.number(), weekStart: z.string() }))
    .handler(async ({ context, input }) => {
      need(context.me, "roster", "edit");
      scopeVenues(context.me, input.venueId);
      const prev = addDays(input.weekStart, -7);
      const rows = await db
        .select()
        .from(shifts)
        .where(and(eq(shifts.venueId, input.venueId), gte(shifts.date, prev), lte(shifts.date, addDays(prev, 6))));
      const existing = await db
        .select({ id: shifts.id })
        .from(shifts)
        .where(and(eq(shifts.venueId, input.venueId), gte(shifts.date, input.weekStart), lte(shifts.date, addDays(input.weekStart, 6))));
      if (existing.length) await db.delete(shifts).where(inArray(shifts.id, existing.map((e) => e.id)));
      if (rows.length) {
        await db.insert(shifts).values(
          rows.map(({ id: _id, ...s }) => ({ ...s, date: addDays(s.date, 7), published: false })),
        );
      }
      return { copied: rows.length };
    }),
};
