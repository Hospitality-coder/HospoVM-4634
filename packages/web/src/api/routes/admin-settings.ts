import { z } from "zod";
import { eq } from "drizzle-orm";
import { member } from "../middleware/auth";
import { db } from "../database";
import { venues, integrations } from "../database/schema";
import { needAdmin, getRoleDefaults, getModulesEnabled, setSetting, need } from "../lib/permissions";
import { getPasswordPolicy } from "../lib/passwords";
import { MIN_PASSWORD } from "../../shared/passwords";
import { SENSITIVE, type Level } from "../../shared/modules";

const levelZ = z.enum(["none", "view", "edit"]);

export const adminSettings = {
  get: member.handler(async ({ context }) => {
    needAdmin(context.me);
    return { roleDefaults: await getRoleDefaults(), modulesEnabled: await getModulesEnabled(), passwordPolicy: await getPasswordPolicy() };
  }),

  setPasswordPolicy: member
    .input(z.object({ defaultPassword: z.string().trim().min(MIN_PASSWORD).max(128).nullable(), requireChange: z.boolean() }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      await setSetting("passwordPolicy", input);
      return { ok: true };
    }),

  setRoleDefaults: member
    .input(z.object({ manager: z.record(z.string(), levelZ), staff: z.record(z.string(), levelZ) }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      const staff: Record<string, Level> = { ...input.staff };
      for (const k of Object.keys(staff)) if (SENSITIVE.has(k as never) && staff[k] === "edit") staff[k] = "view";
      await setSetting("roleDefaults", { manager: input.manager, staff });
      return { ok: true };
    }),

  setModulesEnabled: member
    .input(z.record(z.string(), z.boolean()))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      await setSetting("modulesEnabled", input);
      return { ok: true };
    }),

  venues: member.handler(async () => db.select().from(venues)),

  updateVenue: member
    .input(z.object({
      id: z.number(), name: z.string().min(1), shortName: z.string().min(1), address: z.string().nullish(),
      phone: z.string().nullish(), email: z.string().nullish(), labourTarget: z.number().min(0).max(100),
    }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      const { id, ...rest } = input;
      await db.update(venues).set(rest).where(eq(venues.id, id));
      return { ok: true };
    }),

  integrations: member.handler(async ({ context }) => {
    need(context.me, "integrations", "view");
    const rows = await db.select().from(integrations);
    return rows.map((r) => ({
      ...r,
      config: context.me.role === "admin" ? r.config : null,
    }));
  }),

  updateIntegration: member
    .input(z.object({ key: z.string(), status: z.string(), config: z.record(z.string(), z.string()) }))
    .handler(async ({ context, input }) => {
      need(context.me, "integrations", "edit");
      await db.update(integrations).set({ status: input.status, config: input.config, updatedAt: new Date() }).where(eq(integrations.key, input.key));
      return { ok: true };
    }),
};
