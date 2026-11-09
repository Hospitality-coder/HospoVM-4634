import { z } from "zod";
import { eq, inArray } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import {
  user, session, profiles, userVenues, permissions, onboardingAssignments, onboardingProgress, onboardingJourneys,
} from "../database/schema";
import { auth } from "../auth";
import { needAdmin, computePerms, can } from "../lib/permissions";
import { MODULE_KEYS, type Role } from "../../shared/modules";

const levelZ = z.enum(["none", "view", "edit"]);
const roleZ = z.enum(["admin", "manager", "staff"]);
const COLORS = ["#D7261E", "#B8924A", "#2F6B57", "#160F3F", "#8C5A3C", "#5E6B7A", "#A23B5C", "#C98A1B"];

const profileFields = {
  name: z.string().min(1),
  role: roleZ,
  position: z.string().min(1),
  department: z.string().min(1),
  phone: z.string().nullish(),
  hourlyRate: z.number().min(0).optional(),
  employmentType: z.string().optional(),
  startDate: z.string().nullish(),
  venueIds: z.array(z.number()),
  journeyId: z.number().nullish(),
};

async function setVenues(userId: string, venueIds: number[]) {
  await db.delete(userVenues).where(eq(userVenues.userId, userId));
  if (venueIds.length) await db.insert(userVenues).values(venueIds.map((venueId) => ({ userId, venueId })));
}

async function setJourney(userId: string, journeyId: number | null | undefined) {
  if (journeyId === undefined) return;
  const [cur] = await db.select().from(onboardingAssignments).where(eq(onboardingAssignments.userId, userId));
  if (journeyId === null) {
    if (cur) await db.delete(onboardingAssignments).where(eq(onboardingAssignments.userId, userId));
    return;
  }
  if (cur?.journeyId === journeyId) return;
  await db.delete(onboardingProgress).where(eq(onboardingProgress.userId, userId));
  await db
    .insert(onboardingAssignments)
    .values({ userId, journeyId, status: "in_progress" })
    .onConflictDoUpdate({
      target: onboardingAssignments.userId,
      set: { journeyId, status: "in_progress", approvedAt: null, approvedBy: null, startedAt: new Date() },
    });
}

export const adminUsers = {
  list: member.handler(async ({ context }) => {
    needAdmin(context.me);
    const rows = await db.select().from(user).innerJoin(profiles, eq(profiles.userId, user.id));
    const uv = await db.select().from(userVenues);
    const ob = await db.select().from(onboardingAssignments);
    const journeys = await db.select().from(onboardingJourneys);
    return rows.map(({ user: u, profiles: p }) => {
      const a = ob.find((o) => o.userId === u.id);
      return {
        id: u.id, name: u.name, email: u.email, ...p,
        venueIds: uv.filter((v) => v.userId === u.id).map((v) => v.venueId),
        onboarding: a ? { ...a, journeyName: journeys.find((j) => j.id === a.journeyId)?.name } : null,
      };
    });
  }),

  get: member.input(z.object({ id: z.string() })).handler(async ({ context, input }) => {
    needAdmin(context.me);
    const [row] = await db.select().from(user).innerJoin(profiles, eq(profiles.userId, user.id)).where(eq(user.id, input.id));
    if (!row) throw new ORPCError("NOT_FOUND");
    const venuesRows = await db.select().from(userVenues).where(eq(userVenues.userId, input.id));
    const overrides = await db.select().from(permissions).where(eq(permissions.userId, input.id));
    const [ob] = await db.select().from(onboardingAssignments).where(eq(onboardingAssignments.userId, input.id));
    const effective = await computePerms(input.id, row.profiles.role as Role, false);
    return {
      id: row.user.id, name: row.user.name, email: row.user.email, ...row.profiles,
      venueIds: venuesRows.map((v) => v.venueId),
      overrides: Object.fromEntries(overrides.map((o) => [o.module, o.level])),
      effective,
      journeyId: ob?.journeyId ?? null,
      onboardingStatus: ob?.status ?? null,
    };
  }),

  create: member
    .input(z.object({ email: z.string().email(), password: z.string().min(8), ...profileFields }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      const email = input.email.toLowerCase();
      const [exists] = await db.select().from(user).where(eq(user.email, email));
      if (exists) throw new ORPCError("CONFLICT", { message: "An account with this email already exists." });
      const res = await auth.api.signUpEmail({ body: { email, password: input.password, name: input.name } });
      const id = res.user.id;
      await db.delete(session).where(eq(session.userId, id));
      await db.insert(profiles).values({
        userId: id, role: input.role, position: input.position, department: input.department,
        phone: input.phone ?? null, hourlyRate: input.hourlyRate ?? 30, employmentType: input.employmentType ?? "Casual",
        startDate: input.startDate ?? null, primaryVenueId: input.venueIds[0] ?? null,
        avatarColor: COLORS[Math.floor(Math.random() * COLORS.length)], mustChangePassword: true,
      });
      await setVenues(id, input.venueIds);
      if (input.role === "staff") await setJourney(id, input.journeyId ?? null);
      return { id };
    }),

  update: member
    .input(z.object({ id: z.string(), ...profileFields }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      await db.update(user).set({ name: input.name }).where(eq(user.id, input.id));
      await db
        .update(profiles)
        .set({
          role: input.role, position: input.position, department: input.department, phone: input.phone ?? null,
          ...(input.hourlyRate !== undefined ? { hourlyRate: input.hourlyRate } : {}),
          ...(input.employmentType ? { employmentType: input.employmentType } : {}),
          startDate: input.startDate ?? null, primaryVenueId: input.venueIds[0] ?? null,
        })
        .where(eq(profiles.userId, input.id));
      await setVenues(input.id, input.venueIds);
      await setJourney(input.id, input.role === "staff" ? (input.journeyId ?? null) : null);
      return { ok: true };
    }),

  setPermissions: member
    .input(z.object({ id: z.string(), overrides: z.record(z.string(), levelZ.nullable()) }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      await db.delete(permissions).where(eq(permissions.userId, input.id));
      const rows = Object.entries(input.overrides)
        .filter(([m, l]) => l && MODULE_KEYS.includes(m as never))
        .map(([module, level]) => ({ userId: input.id, module, level: level! }));
      if (rows.length) await db.insert(permissions).values(rows);
      return { ok: true };
    }),

  resetPassword: member
    .input(z.object({ id: z.string(), password: z.string().min(8) }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      const ctx = await auth.$context;
      const hash = await ctx.password.hash(input.password);
      await ctx.internalAdapter.updatePassword(input.id, hash);
      await db.update(profiles).set({ mustChangePassword: true }).where(eq(profiles.userId, input.id));
      await db.delete(session).where(eq(session.userId, input.id));
      return { ok: true };
    }),

  setActive: member
    .input(z.object({ id: z.string(), active: z.boolean() }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      if (input.id === context.me.id) throw new ORPCError("BAD_REQUEST", { message: "You can't deactivate yourself." });
      await db.update(profiles).set({ active: input.active }).where(eq(profiles.userId, input.id));
      if (!input.active) await db.delete(session).where(eq(session.userId, input.id));
      return { ok: true };
    }),

  /** Lightweight people list for pickers (chat members, assignments). */
  directory: member.handler(async ({ context }) => {
    const rows = await db
      .select({ id: user.id, name: user.name, position: profiles.position, role: profiles.role, avatarColor: profiles.avatarColor, active: profiles.active })
      .from(user)
      .innerJoin(profiles, eq(profiles.userId, user.id));
    const uv = await db.select().from(userVenues).where(inArray(userVenues.venueId, context.me.venueIds.length ? context.me.venueIds : [-1]));
    const allowed = new Set(uv.map((v) => v.userId));
    const seeAll = context.me.role === "admin" || can(context.me, "chat", "edit");
    return rows
      .filter((r) => r.active && (seeAll || allowed.has(r.id)))
      .map((r) => ({ ...r, venueIds: uv.filter((v) => v.userId === r.id).map((v) => v.venueId) }));
  }),
};
