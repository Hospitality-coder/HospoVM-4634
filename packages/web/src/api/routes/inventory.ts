import { z } from "zod";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import { inventoryItems, stockLevels, stockMovements, suppliers, user, venues } from "../database/schema";
import { need, can, scopeVenues, type Me } from "../lib/permissions";

async function bump(itemId: number, venueId: number, delta: number, absolute?: number) {
  const [lvl] = await db.select().from(stockLevels).where(and(eq(stockLevels.itemId, itemId), eq(stockLevels.venueId, venueId)));
  if (!lvl) {
    await db.insert(stockLevels).values({ itemId, venueId, onHand: absolute ?? Math.max(0, delta), par: 0, lastCountedAt: absolute != null ? new Date() : null });
    return;
  }
  const onHand = absolute != null ? absolute : Math.max(0, lvl.onHand + delta);
  await db
    .update(stockLevels)
    .set({ onHand, ...(absolute != null ? { lastCountedAt: new Date() } : {}) })
    .where(and(eq(stockLevels.itemId, itemId), eq(stockLevels.venueId, venueId)));
}

function costGuard(me: Me) {
  return can(me, "stock_costs", "view");
}

export const inventory = {
  list: member.input(z.object({ venueId: z.number() })).handler(async ({ context, input }) => {
    const me = context.me;
    need(me, "inventory", "view");
    scopeVenues(me, input.venueId);
    const items = await db.select().from(inventoryItems).where(eq(inventoryItems.active, true));
    const levels = await db.select().from(stockLevels).where(eq(stockLevels.venueId, input.venueId));
    const sups = await db.select().from(suppliers);
    const showCost = costGuard(me);
    const rows = items.map((i) => {
      const l = levels.find((x) => x.itemId === i.id);
      const onHand = l?.onHand ?? 0;
      const par = l?.par ?? 0;
      return {
        id: i.id, name: i.name, category: i.category, unit: i.unit, sku: i.sku,
        supplier: sups.find((s) => s.id === i.supplierId)?.name ?? null, supplierId: i.supplierId,
        onHand, par, lastCountedAt: l?.lastCountedAt ?? null,
        status: par > 0 && onHand <= par * 0.5 ? "critical" : par > 0 && onHand < par ? "low" : "ok",
        unitCost: showCost ? i.unitCost : null,
        value: showCost ? onHand * i.unitCost : null,
      };
    });
    return {
      items: rows.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)),
      totals: {
        items: rows.length,
        low: rows.filter((r) => r.status !== "ok").length,
        value: showCost ? rows.reduce((a, r) => a + (r.value ?? 0), 0) : null,
      },
      canEdit: can(me, "inventory", "edit"),
      canEditCost: can(me, "stock_costs", "edit"),
    };
  }),

  movements: member.input(z.object({ venueId: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "inventory", "view");
    scopeVenues(context.me, input.venueId);
    const rows = await db
      .select({ m: stockMovements, item: inventoryItems.name, unit: inventoryItems.unit, cost: inventoryItems.unitCost, by: user.name })
      .from(stockMovements)
      .innerJoin(inventoryItems, eq(inventoryItems.id, stockMovements.itemId))
      .leftJoin(user, eq(user.id, stockMovements.userId))
      .where(eq(stockMovements.venueId, input.venueId))
      .orderBy(desc(stockMovements.createdAt))
      .limit(80);
    const showCost = costGuard(context.me);
    return rows.map((r) => ({ ...r.m, item: r.item, unit: r.unit, by: r.by, value: showCost ? Math.abs(r.m.qty) * r.cost : null }));
  }),

  move: member
    .input(z.object({
      type: z.enum(["receive", "waste", "transfer"]),
      itemId: z.number(), venueId: z.number(), qty: z.number().positive(),
      toVenueId: z.number().optional(), note: z.string().nullish(),
    }))
    .handler(async ({ context, input }) => {
      need(context.me, "inventory", "edit");
      scopeVenues(context.me, input.venueId);
      const base = { itemId: input.itemId, userId: context.me.id, note: input.note ?? null };
      if (input.type === "receive") {
        await bump(input.itemId, input.venueId, input.qty);
        await db.insert(stockMovements).values({ ...base, venueId: input.venueId, type: "receive", qty: input.qty });
      } else if (input.type === "waste") {
        await bump(input.itemId, input.venueId, -input.qty);
        await db.insert(stockMovements).values({ ...base, venueId: input.venueId, type: "waste", qty: -input.qty });
      } else {
        if (!input.toVenueId || input.toVenueId === input.venueId) throw new ORPCError("BAD_REQUEST", { message: "Pick a different destination venue." });
        const [to] = await db.select().from(venues).where(eq(venues.id, input.toVenueId));
        const [from] = await db.select().from(venues).where(eq(venues.id, input.venueId));
        await bump(input.itemId, input.venueId, -input.qty);
        await bump(input.itemId, input.toVenueId, input.qty);
        await db.insert(stockMovements).values([
          { ...base, venueId: input.venueId, type: "transfer_out", qty: -input.qty, note: `To ${to?.shortName}${input.note ? " · " + input.note : ""}` },
          { ...base, venueId: input.toVenueId, type: "transfer_in", qty: input.qty, note: `From ${from?.shortName}${input.note ? " · " + input.note : ""}` },
        ]);
      }
      return { ok: true };
    }),

  count: member
    .input(z.object({ venueId: z.number(), counts: z.array(z.object({ itemId: z.number(), onHand: z.number().min(0) })) }))
    .handler(async ({ context, input }) => {
      need(context.me, "inventory", "edit");
      scopeVenues(context.me, input.venueId);
      for (const c of input.counts) {
        const [lvl] = await db.select().from(stockLevels).where(and(eq(stockLevels.itemId, c.itemId), eq(stockLevels.venueId, input.venueId)));
        const diff = c.onHand - (lvl?.onHand ?? 0);
        await bump(c.itemId, input.venueId, 0, c.onHand);
        await db.insert(stockMovements).values({ itemId: c.itemId, venueId: input.venueId, type: "count", qty: diff, userId: context.me.id, note: `Counted ${c.onHand}` });
      }
      return { counted: input.counts.length };
    }),

  setPar: member
    .input(z.object({ venueId: z.number(), itemId: z.number(), par: z.number().min(0) }))
    .handler(async ({ context, input }) => {
      need(context.me, "inventory", "edit");
      scopeVenues(context.me, input.venueId);
      await db
        .insert(stockLevels)
        .values({ itemId: input.itemId, venueId: input.venueId, onHand: 0, par: input.par })
        .onConflictDoUpdate({ target: [stockLevels.itemId, stockLevels.venueId], set: { par: input.par } });
      return { ok: true };
    }),

  saveItem: member
    .input(z.object({
      id: z.number().optional(), name: z.string().min(1), category: z.string().min(1), unit: z.string().min(1),
      sku: z.string().nullish(), supplierId: z.number().nullish(), unitCost: z.number().min(0).nullish(),
    }))
    .handler(async ({ context, input }) => {
      need(context.me, "inventory", "edit");
      const { id, unitCost, ...rest } = input;
      const set: Record<string, unknown> = { ...rest, supplierId: rest.supplierId ?? null };
      if (unitCost != null && can(context.me, "stock_costs", "edit")) set.unitCost = unitCost;
      if (id) {
        await db.update(inventoryItems).set(set).where(eq(inventoryItems.id, id));
        return { id };
      }
      const [row] = await db.insert(inventoryItems).values(set as typeof inventoryItems.$inferInsert).returning();
      return { id: row.id };
    }),

  archiveItem: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "inventory", "edit");
    await db.update(inventoryItems).set({ active: false }).where(eq(inventoryItems.id, input.id));
    return { ok: true };
  }),

  suppliers: member.handler(async ({ context }) => {
    need(context.me, "inventory", "view");
    const rows = await db.select().from(suppliers);
    const counts = await db.select({ id: inventoryItems.supplierId, n: sql<number>`count(*)` }).from(inventoryItems).groupBy(inventoryItems.supplierId);
    return rows.map((s) => ({ ...s, items: counts.find((c) => c.id === s.id)?.n ?? 0 }));
  }),

  saveSupplier: member
    .input(z.object({ id: z.number().optional(), name: z.string().min(1), contact: z.string().nullish(), email: z.string().nullish(), phone: z.string().nullish(), leadDays: z.number().min(0) }))
    .handler(async ({ context, input }) => {
      need(context.me, "inventory", "edit");
      const { id, ...rest } = input;
      if (id) await db.update(suppliers).set(rest).where(eq(suppliers.id, id));
      else await db.insert(suppliers).values(rest);
      return { ok: true };
    }),

  /** Bulk import (CSV parsed client-side): name, category, unit, onHand, par, unitCost */
  importRows: member
    .input(z.object({
      venueId: z.number(),
      rows: z.array(z.object({ name: z.string(), category: z.string(), unit: z.string(), onHand: z.number().optional(), par: z.number().optional(), unitCost: z.number().optional() })),
    }))
    .handler(async ({ context, input }) => {
      need(context.me, "inventory", "edit");
      scopeVenues(context.me, input.venueId);
      const allowCost = can(context.me, "stock_costs", "edit");
      const existing = await db.select().from(inventoryItems);
      let created = 0;
      let updated = 0;
      for (const r of input.rows) {
        let item = existing.find((e) => e.name.toLowerCase() === r.name.trim().toLowerCase());
        if (!item) {
          [item] = await db.insert(inventoryItems).values({ name: r.name.trim(), category: r.category || "General", unit: r.unit || "each", unitCost: allowCost ? (r.unitCost ?? 0) : 0 }).returning();
          created++;
        } else {
          updated++;
          if (allowCost && r.unitCost != null) await db.update(inventoryItems).set({ unitCost: r.unitCost }).where(eq(inventoryItems.id, item.id));
        }
        await db
          .insert(stockLevels)
          .values({ itemId: item.id, venueId: input.venueId, onHand: r.onHand ?? 0, par: r.par ?? 0 })
          .onConflictDoUpdate({
            target: [stockLevels.itemId, stockLevels.venueId],
            set: { ...(r.onHand != null ? { onHand: r.onHand } : {}), ...(r.par != null ? { par: r.par } : {}) },
          });
      }
      return { created, updated };
    }),

  lowAcross: member.handler(async ({ context }) => {
    need(context.me, "inventory", "view");
    const ids = context.me.venueIds;
    const levels = await db.select().from(stockLevels).innerJoin(inventoryItems, eq(inventoryItems.id, stockLevels.itemId)).where(inArray(stockLevels.venueId, ids.length ? ids : [-1]));
    return levels
      .filter((l) => l.inventory_items.active && l.stock_levels.par > 0 && l.stock_levels.onHand < l.stock_levels.par)
      .map((l) => ({ venueId: l.stock_levels.venueId, itemId: l.inventory_items.id, name: l.inventory_items.name, onHand: l.stock_levels.onHand, par: l.stock_levels.par, unit: l.inventory_items.unit }));
  }),
};
