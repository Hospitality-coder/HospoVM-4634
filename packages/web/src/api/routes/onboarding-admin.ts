import { z } from "zod";
import { eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import { onboardingJourneys, onboardingSteps, onboardingAssignments, courses } from "../database/schema";
import { JOURNEY_POSITIONS } from "../../shared/journey-position";
import { needAdmin, scopeVenues } from "../lib/permissions";

const linkZ = z.object({ label: z.string().min(1), url: z.string().min(1) });
const quizZ = z.object({ q: z.string().min(1), options: z.array(z.string()).min(2), answer: z.number() });
const stepZ = z.object({
  id: z.number().optional(),
  journeyId: z.number(),
  type: z.enum(["document", "video", "course", "quiz", "acknowledge"]),
  title: z.string().min(1),
  body: z.string().default(""),
  links: z.array(linkZ).default([]),
  videoUrl: z.string().nullish(),
  courseId: z.number().nullish(),
  quiz: z.array(quizZ).nullish(),
  passMark: z.number().min(0).max(100).default(80),
  required: z.boolean().default(true),
});

export const onboardingAdmin = {
  list: member.handler(async ({ context }) => {
    needAdmin(context.me);
    const js = await db.select().from(onboardingJourneys);
    const steps = await db.select().from(onboardingSteps);
    const assigns = await db.select().from(onboardingAssignments);
    return js.map((j) => ({
      ...j,
      steps: steps.filter((s) => s.journeyId === j.id).sort((a, b) => a.sortOrder - b.sortOrder),
      people: assigns.filter((a) => a.journeyId === j.id).length,
      awaiting: assigns.filter((a) => a.journeyId === j.id && a.status === "awaiting_approval").length,
    }));
  }),

  courses: member.handler(async ({ context }) => {
    needAdmin(context.me);
    return db.select({ id: courses.id, title: courses.title }).from(courses);
  }),

  saveJourney: member
    .input(z.object({ id: z.number().optional(), name: z.string().min(1), description: z.string().nullish(), color: z.string().default("#D7261E"), venueId: z.number().int().positive().nullish(), position: z.enum(JOURNEY_POSITIONS).nullish() }))
    .handler(async ({ context, input }) => {
      needAdmin(context.me);
      if (input.venueId != null) scopeVenues(context.me, input.venueId);
      const { id, ...rest } = input;
      if (id) {
        await db.update(onboardingJourneys).set(rest).where(eq(onboardingJourneys.id, id));
        return { id };
      }
      const [row] = await db.insert(onboardingJourneys).values(rest).returning();
      return { id: row.id };
    }),

  setActive: member.input(z.object({ id: z.number(), active: z.boolean() })).handler(async ({ context, input }) => {
    needAdmin(context.me);
    await db.update(onboardingJourneys).set({ active: input.active }).where(eq(onboardingJourneys.id, input.id));
    return { ok: true };
  }),

  duplicate: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    needAdmin(context.me);
    const [j] = await db.select().from(onboardingJourneys).where(eq(onboardingJourneys.id, input.id));
    if (!j) throw new ORPCError("NOT_FOUND");
    const [copy] = await db.insert(onboardingJourneys).values({ name: `${j.name} (copy)`, description: j.description, color: j.color, venueId: j.venueId, position: j.position }).returning();
    const steps = await db.select().from(onboardingSteps).where(eq(onboardingSteps.journeyId, j.id));
    if (steps.length) await db.insert(onboardingSteps).values(steps.map(({ id: _id, ...s }) => ({ ...s, journeyId: copy.id })));
    return { id: copy.id };
  }),

  deleteJourney: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    needAdmin(context.me);
    const used = await db.select().from(onboardingAssignments).where(eq(onboardingAssignments.journeyId, input.id));
    if (used.length) throw new ORPCError("BAD_REQUEST", { message: "Journey is assigned to staff — archive it instead." });
    await db.delete(onboardingJourneys).where(eq(onboardingJourneys.id, input.id));
    return { ok: true };
  }),

  saveStep: member.input(stepZ).handler(async ({ context, input }) => {
    needAdmin(context.me);
    const { id, ...rest } = input;
    const data = { ...rest, videoUrl: rest.videoUrl ?? null, courseId: rest.courseId ?? null, quiz: rest.quiz ?? null };
    if (id) {
      await db.update(onboardingSteps).set(data).where(eq(onboardingSteps.id, id));
      return { id };
    }
    const existing = await db.select().from(onboardingSteps).where(eq(onboardingSteps.journeyId, input.journeyId));
    const [row] = await db.insert(onboardingSteps).values({ ...data, sortOrder: existing.length }).returning();
    return { id: row.id };
  }),

  deleteStep: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    needAdmin(context.me);
    await db.delete(onboardingSteps).where(eq(onboardingSteps.id, input.id));
    return { ok: true };
  }),

  reorder: member.input(z.object({ ids: z.array(z.number()) })).handler(async ({ context, input }) => {
    needAdmin(context.me);
    for (const [i, id] of input.ids.entries()) {
      await db.update(onboardingSteps).set({ sortOrder: i }).where(eq(onboardingSteps.id, id));
    }
    return { ok: true };
  }),
};
