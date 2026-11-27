import { z } from "zod";
import { and, gte, inArray, lte } from "drizzle-orm";
import { member } from "../middleware/auth";
import { db } from "../database";
import { dailySales } from "../database/schema";
import { need, scopeVenues, can } from "../lib/permissions";
import { today, addDays } from "../lib/dates";

import { takingsImport } from "./takings-import";

export const sales = {
  ...takingsImport,
  list: member
    .input(z.object({ venueId: z.number().nullish(), from: z.string().optional(), to: z.string().optional() }))
    .handler(async ({ context, input }) => {
      need(context.me, "sales", "view");
      const ids = scopeVenues(context.me, input.venueId ?? null);
      const to = input.to ?? today();
      const from = input.from ?? addDays(to, -29);
      const rows = await db
        .select()
        .from(dailySales)
        .where(and(inArray(dailySales.venueId, ids.length ? ids : [-1]), gte(dailySales.date, from), lte(dailySales.date, to)));
      return { from, to, rows: rows.sort((a, b) => b.date.localeCompare(a.date)), canEdit: can(context.me, "sales", "edit") };
    }),

  save: member
    .input(z.object({ venueId: z.number(), date: z.string(), revenue: z.number().min(0), covers: z.number().min(0) }))
    .handler(async ({ context, input }) => {
      need(context.me, "sales", "edit");
      scopeVenues(context.me, input.venueId);
      await db
        .insert(dailySales)
        .values({ ...input, source: "manual" })
        .onConflictDoUpdate({ target: [dailySales.venueId, dailySales.date], set: { revenue: input.revenue, covers: input.covers, source: "manual" } });
      return { ok: true };
    }),
};
