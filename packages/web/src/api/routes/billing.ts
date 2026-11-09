import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { authed } from "../middleware/auth";
import { db } from "../database";
import { workspace, accessCodes } from "../database/schema";
import { autumn, PLAN_ID, workspaceAccess, getWorkspace, clearAccessCache } from "../lib/billing";
import { needAdmin } from "../lib/permissions";

export const billing = {
  status: authed.handler(async ({ context }) => {
    const access = await workspaceAccess();
    const ws = await getWorkspace();
    let plan: { name: string; amount: number; interval: string } | null = null;
    try {
      const p = await autumn.plans.get({ planId: PLAN_ID });
      plan = { name: p.name, amount: p.price?.amount ?? 149, interval: p.price?.interval ?? "month" };
    } catch {
      plan = { name: "Teahouse Group Pro", amount: 149, interval: "month" };
    }
    return {
      active: access.active,
      mode: access.mode,
      isAdmin: context.me.role === "admin",
      isOwner: ws?.ownerUserId === context.me.id,
      code: context.me.role === "admin" ? ws?.accessCode : null,
      grantedAt: ws?.accessGrantedAt,
      plan,
    };
  }),

  checkout: authed
    .input(z.object({ returnUrl: z.string() }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      const ws = await getWorkspace();
      if (!ws?.ownerUserId) await db.update(workspace).set({ ownerUserId: context.me.id }).where(eq(workspace.id, 1));
      const ownerId = ws?.ownerUserId ?? context.me.id;
      await autumn.customers.getOrCreate({ customerId: ownerId, name: context.me.name, email: context.me.email });
      const res = await autumn.billing.attach({
        customerId: ownerId,
        planId: PLAN_ID,
        successUrl: input.returnUrl,
        redirectMode: "always",
      });
      clearAccessCache();
      return { url: res.paymentUrl };
    }),

  portal: authed
    .input(z.object({ returnUrl: z.string() }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      const ws = await getWorkspace();
      const res = await autumn.billing.openCustomerPortal({
        customerId: ws?.ownerUserId ?? context.me.id,
        returnUrl: input.returnUrl,
      });
      return { url: res.url };
    }),

  refresh: authed.handler(async () => {
    clearAccessCache();
    return workspaceAccess();
  }),

  redeemCode: authed
    .input(z.object({ code: z.string().min(3) }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      const code = input.code.trim().toUpperCase();
      const [row] = await db.select().from(accessCodes).where(eq(accessCodes.code, code));
      if (!row) throw new ORPCError("NOT_FOUND", { message: "That code isn't valid." });
      if (row.expiresAt && row.expiresAt < new Date()) throw new ORPCError("BAD_REQUEST", { message: "That code has expired." });
      if (row.uses >= row.maxUses) throw new ORPCError("BAD_REQUEST", { message: "That code has already been used." });
      await db.update(accessCodes).set({ uses: sql`${accessCodes.uses} + 1` }).where(eq(accessCodes.code, code));
      await db
        .update(workspace)
        .set({ accessMode: "code", accessCode: code, accessGrantedAt: new Date(), ownerUserId: context.me.id })
        .where(eq(workspace.id, 1));
      clearAccessCache();
      return { ok: true, label: row.label };
    }),
};
