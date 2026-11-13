import { z } from "zod";
import { and, eq, inArray, ne } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import {
  user, account, session, profiles, userVenues, permissions, onboardingAssignments, onboardingProgress, onboardingJourneys, pushSubscriptions,
  devicePushTokens, accountDeletions,
} from "../database/schema";
import { getPasswordPolicy, setPasswords } from "../lib/passwords";
import { MIN_PASSWORD } from "../../shared/passwords";
import { isValidPhone, tidyPhone } from "../../shared/phone";
import { auth } from "../auth";
import { needAdmin, computePerms, can } from "../lib/permissions";
import { MODULE_KEYS, type Role } from "../../shared/modules";
import { INTERNAL_EMAIL_DOMAIN, isValidLoginName, normalizeLoginName, publicEmail, tidyName } from "../../shared/identity";

const optionalEmail = z.union([z.literal(""), z.string().email()]).nullish();

/** Validates a full legal name as a login and makes sure nobody else already uses it. */
async function assertLoginName(name: string, exceptId?: string) {
  const login = normalizeLoginName(name);
  if (!isValidLoginName(login)) {
    throw new ORPCError("BAD_REQUEST", { message: "Use the full legal name — letters, spaces, hyphens and apostrophes only (3–80 characters)." });
  }
  const [taken] = await db
    .select({ id: user.id })
    .from(user)
    .where(exceptId ? and(eq(user.username, login), ne(user.id, exceptId)) : eq(user.username, login));
  if (taken) {
    throw new ORPCError("CONFLICT", { message: `Someone already signs in as "${tidyName(name)}". Add a middle name or initial to tell them apart.` });
  }
  return login;
}

async function assertEmailFree(email: string, exceptId?: string) {
  const [taken] = await db
    .select({ id: user.id })
    .from(user)
    .where(exceptId ? and(eq(user.email, email), ne(user.id, exceptId)) : eq(user.email, email));
  if (taken) throw new ORPCError("CONFLICT", { message: "That email is already on another account." });
}

const passwordZ = z.string().min(MIN_PASSWORD, `Passwords need at least ${MIN_PASSWORD} characters.`).max(128);

const levelZ = z.enum(["none", "view", "edit"]);
const roleZ = z.enum(["admin", "manager", "staff"]);
const COLORS = ["#D7261E", "#B8924A", "#2F6B57", "#160F3F", "#8C5A3C", "#5E6B7A", "#A23B5C", "#C98A1B"];

const profileFields = {
  name: z.string().min(1),
  role: roleZ,
  position: z.string().min(1),
  department: z.string().min(1),
  phone: z
    .string()
    .nullish()
    .transform((p) => (p ? tidyPhone(p) : null))
    .refine((p) => !p || isValidPhone(p), "That doesn't look like a phone number — e.g. 0412 345 678."),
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
    const subs = await db.select({ userId: pushSubscriptions.userId }).from(pushSubscriptions);
    const apps = await db.select({ userId: devicePushTokens.userId }).from(devicePushTokens);
    const deleted = await db.select().from(accountDeletions);
    return rows.map(({ user: u, profiles: p }) => {
      const del = deleted.find((d) => d.userId === u.id);
      const a = ob.find((o) => o.userId === u.id);
      return {
        id: u.id, name: u.name, email: publicEmail(u.email), ...p,
        devices: subs.filter((x) => x.userId === u.id).length + apps.filter((x) => x.userId === u.id).length,
        deletedByUserAt: del?.deletedAt ?? null,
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
      id: row.user.id, name: row.user.name, email: publicEmail(row.user.email), ...row.profiles,
      venueIds: venuesRows.map((v) => v.venueId),
      overrides: Object.fromEntries(overrides.map((o) => [o.module, o.level])),
      effective,
      journeyId: ob?.journeyId ?? null,
      onboardingStatus: ob?.status ?? null,
    };
  }),

  create: member
    .input(z.object({ email: optionalEmail, password: passwordZ, requireChange: z.boolean().optional(), ...profileFields }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      const requireChange = input.requireChange ?? (await getPasswordPolicy()).requireChange;
      const name = tidyName(input.name);
      const login = await assertLoginName(name);
      const id = crypto.randomUUID();
      const email = input.email ? input.email.trim().toLowerCase() : `${id}@${INTERNAL_EMAIL_DOMAIN}`;
      if (input.email) await assertEmailFree(email);
      const ctx = await auth.$context;
      const hash = await ctx.password.hash(input.password);
      await db.insert(user).values({ id, name, email, emailVerified: true, username: login, displayUsername: name });
      await db.insert(account).values({ id: crypto.randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash });
      try {
        await db.insert(profiles).values({
          userId: id, role: input.role, position: input.position, department: input.department,
          phone: input.phone ?? null, hourlyRate: input.hourlyRate ?? 30, employmentType: input.employmentType ?? "Casual",
          startDate: input.startDate ?? null, primaryVenueId: input.venueIds[0] ?? null,
          avatarColor: COLORS[Math.floor(Math.random() * COLORS.length)], mustChangePassword: requireChange,
        });
        await setVenues(id, input.venueIds);
        if (input.role === "staff") await setJourney(id, input.journeyId ?? null);
      } catch (e) {
        await db.delete(user).where(eq(user.id, id)); // don't leave a half-made account behind
        throw e;
      }
      return { id, login: name };
    }),

  update: member
    .input(z.object({ id: z.string(), email: optionalEmail, ...profileFields }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      const name = tidyName(input.name);
      const login = await assertLoginName(name, input.id);
      const patch: Partial<typeof user.$inferInsert> = { name, username: login, displayUsername: name };
      if (input.email !== undefined) {
        const email = input.email ? input.email.trim().toLowerCase() : `${input.id}@${INTERNAL_EMAIL_DOMAIN}`;
        if (input.email) await assertEmailFree(email, input.id);
        patch.email = email;
      }
      await db.update(user).set(patch).where(eq(user.id, input.id));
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

  /** Admin picks any password for one person. Signs them out of other devices. */
  resetPassword: member
    .input(z.object({ id: z.string(), password: passwordZ, requireChange: z.boolean().default(false) }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      const [exists] = await db.select({ id: user.id }).from(user).where(eq(user.id, input.id));
      if (!exists) throw new ORPCError("NOT_FOUND", { message: "Account not found." });
      await setPasswords([input.id], input.password, { requireChange: input.requireChange, signOut: input.id !== context.me.id });
      return { ok: true };
    }),

  /** One password for a whole group of people (e.g. all staff at a venue). Admin accounts are never touched. */
  bulkSetPassword: member
    .input(
      z.object({
        password: passwordZ,
        roles: z.array(z.enum(["manager", "staff"])).min(1),
        venueId: z.number().nullish(),
        requireChange: z.boolean().default(false),
        signOut: z.boolean().default(false),
      }),
    )
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      const people = await db
        .select({ id: profiles.userId })
        .from(profiles)
        .where(and(inArray(profiles.role, input.roles), eq(profiles.active, true), ne(profiles.userId, context.me.id)));
      let ids = people.map((p) => p.id);
      if (input.venueId) {
        const at = await db.select({ userId: userVenues.userId }).from(userVenues).where(eq(userVenues.venueId, input.venueId));
        const set = new Set(at.map((a) => a.userId));
        ids = ids.filter((id) => set.has(id));
      }
      const count = await setPasswords(ids, input.password, { requireChange: input.requireChange, signOut: input.signOut });
      return { count };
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

  /** Permanently remove someone who deleted their own account from the app (also removes their work history). */
  purge: member.input(z.object({ id: z.string() })).handler(async ({ context, input }) => {
    needAdmin(context.me);
    const [del] = await db.select().from(accountDeletions).where(eq(accountDeletions.userId, input.id));
    if (!del) throw new ORPCError("BAD_REQUEST", { message: "Only accounts the person deleted themselves can be removed permanently." });
    await db.delete(user).where(eq(user.id, input.id));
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
