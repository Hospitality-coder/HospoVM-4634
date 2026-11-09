import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import { courses, courseModules, moduleCompletions, courseAssignments, certifications, user, profiles, userVenues, onboardingAssignments, onboardingSteps } from "../database/schema";
import { need, can, type Me } from "../lib/permissions";
import { today, addDays } from "../lib/dates";

/** Training view access, or the course is a step in the user's onboarding journey. */
async function needCourse(me: Me, courseId: number) {
  if (can(me, "training", "view")) return;
  const [a] = await db.select().from(onboardingAssignments).where(eq(onboardingAssignments.userId, me.id));
  if (a) {
    const steps = await db.select().from(onboardingSteps).where(and(eq(onboardingSteps.journeyId, a.journeyId), eq(onboardingSteps.courseId, courseId)));
    if (steps.length) return;
  }
  need(me, "training", "view");
}

const quizZ = z.array(z.object({ q: z.string(), options: z.array(z.string()).min(2), answer: z.number() })).nullish();

export const training = {
  courses: member.handler(async ({ context }) => {
    const me = context.me;
    need(me, "training", "view");
    const editor = can(me, "training", "edit");
    const list = await db.select().from(courses);
    const mods = await db.select().from(courseModules);
    const done = await db.select().from(moduleCompletions).where(eq(moduleCompletions.userId, me.id));
    const mine = await db.select().from(courseAssignments).where(eq(courseAssignments.userId, me.id));
    const allAssign = editor ? await db.select().from(courseAssignments) : [];
    return list
      .filter((c) => c.published || editor)
      .map((c) => {
        const cm = mods.filter((m) => m.courseId === c.id);
        const d = cm.filter((m) => done.some((x) => x.moduleId === m.id)).length;
        const a = mine.find((x) => x.courseId === c.id);
        return {
          ...c, modules: cm.length, done: d, assigned: !!a, dueDate: a?.dueDate ?? null,
          assignedCount: editor ? allAssign.filter((x) => x.courseId === c.id).length : null,
        };
      });
  }),

  course: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    await needCourse(context.me, input.id);
    const [c] = await db.select().from(courses).where(eq(courses.id, input.id));
    if (!c) throw new ORPCError("NOT_FOUND");
    const mods = (await db.select().from(courseModules).where(eq(courseModules.courseId, c.id))).sort((a, b) => a.sortOrder - b.sortOrder);
    const done = await db.select().from(moduleCompletions).where(eq(moduleCompletions.userId, context.me.id));
    const editor = can(context.me, "training", "edit");
    return {
      ...c,
      canEdit: editor,
      modules: mods.map((m) => ({
        ...m,
        // Hide answers from learners
        quiz: m.quiz?.map((q) => ({ q: q.q, options: q.options, answer: editor ? q.answer : -1 })) ?? null,
        completed: done.some((d) => d.moduleId === m.id),
        score: done.find((d) => d.moduleId === m.id)?.score ?? null,
      })),
    };
  }),

  completeModule: member
    .input(z.object({ moduleId: z.number(), answers: z.array(z.number()).optional() }))
    .handler(async ({ context, input }) => {
      const [m] = await db.select().from(courseModules).where(eq(courseModules.id, input.moduleId));
      if (!m) throw new ORPCError("NOT_FOUND");
      await needCourse(context.me, m.courseId);
      let score: number | null = null;
      if (m.quiz?.length) {
        const a = input.answers ?? [];
        const right = m.quiz.filter((q, i) => a[i] === q.answer).length;
        score = Math.round((right / m.quiz.length) * 100);
        if (score < 80) return { passed: false, score, correct: m.quiz.map((q) => q.answer) };
      }
      await db
        .insert(moduleCompletions)
        .values({ userId: context.me.id, moduleId: m.id, score })
        .onConflictDoUpdate({ target: [moduleCompletions.userId, moduleCompletions.moduleId], set: { score, completedAt: new Date() } });
      return { passed: true, score, correct: null };
    }),

  saveCourse: member
    .input(z.object({
      id: z.number().optional(), title: z.string().min(1), description: z.string().nullish(), category: z.string(),
      audience: z.string(), estMinutes: z.number(), required: z.boolean(), color: z.string(), published: z.boolean(),
    }))
    .handler(async ({ context, input }) => {
      need(context.me, "training", "edit");
      const { id, ...rest } = input;
      if (id) {
        await db.update(courses).set(rest).where(eq(courses.id, id));
        return { id };
      }
      const [row] = await db.insert(courses).values(rest).returning();
      return { id: row.id };
    }),

  deleteCourse: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "training", "edit");
    await db.delete(courses).where(eq(courses.id, input.id));
    return { ok: true };
  }),

  saveModule: member
    .input(z.object({ id: z.number().optional(), courseId: z.number(), sortOrder: z.number(), title: z.string().min(1), content: z.string(), videoUrl: z.string().nullish(), quiz: quizZ }))
    .handler(async ({ context, input }) => {
      need(context.me, "training", "edit");
      const { id, ...rest } = input;
      const vals = { ...rest, videoUrl: rest.videoUrl || null, quiz: rest.quiz?.length ? rest.quiz : null };
      if (id) await db.update(courseModules).set(vals).where(eq(courseModules.id, id));
      else await db.insert(courseModules).values(vals);
      return { ok: true };
    }),

  deleteModule: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "training", "edit");
    await db.delete(courseModules).where(eq(courseModules.id, input.id));
    return { ok: true };
  }),

  assign: member
    .input(z.object({ courseId: z.number(), userIds: z.array(z.string()), dueDate: z.string().nullish() }))
    .handler(async ({ context, input }) => {
      need(context.me, "training", "edit");
      for (const userId of input.userIds) {
        await db
          .insert(courseAssignments)
          .values({ courseId: input.courseId, userId, dueDate: input.dueDate ?? null, assignedBy: context.me.id })
          .onConflictDoUpdate({ target: [courseAssignments.courseId, courseAssignments.userId], set: { dueDate: input.dueDate ?? null } });
      }
      return { ok: true };
    }),

  /** Manager matrix: staff × assigned courses. */
  matrix: member.input(z.object({ venueId: z.number().nullish() })).handler(async ({ context, input }) => {
    need(context.me, "training", "edit");
    const vids = input.venueId ? [input.venueId] : context.me.venueIds;
    const uv = await db.select().from(userVenues).where(inArray(userVenues.venueId, vids.length ? vids : [-1]));
    const ids = [...new Set(uv.map((v) => v.userId))];
    if (!ids.length) return { people: [], courses: [] };
    const people = await db.select({ id: user.id, name: user.name, position: profiles.position, avatarColor: profiles.avatarColor, active: profiles.active }).from(user).innerJoin(profiles, eq(profiles.userId, user.id)).where(inArray(user.id, ids));
    const cs = await db.select().from(courses);
    const mods = await db.select().from(courseModules);
    const assigns = await db.select().from(courseAssignments).where(inArray(courseAssignments.userId, ids));
    const done = await db.select().from(moduleCompletions).where(inArray(moduleCompletions.userId, ids));
    return {
      courses: cs.map((c) => ({ id: c.id, title: c.title, color: c.color })),
      people: people.filter((p) => p.active).map((p) => ({
        ...p,
        cells: Object.fromEntries(cs.map((c) => {
          const a = assigns.find((x) => x.userId === p.id && x.courseId === c.id);
          if (!a) return [c.id, null];
          const cm = mods.filter((m) => m.courseId === c.id);
          const d = cm.filter((m) => done.some((x) => x.userId === p.id && x.moduleId === m.id)).length;
          return [c.id, { done: d, total: cm.length, dueDate: a.dueDate }];
        })),
      })),
    };
  }),

  /* ── Compliance / certifications ── */
  certs: member.input(z.object({ venueId: z.number().nullish() })).handler(async ({ context, input }) => {
    const me = context.me;
    need(me, "compliance", "view");
    const soon = addDays(today(), 30);
    const t = today();
    let rows;
    if (can(me, "compliance", "edit")) {
      const vids = input.venueId ? [input.venueId] : me.venueIds;
      const uv = await db.select().from(userVenues).where(inArray(userVenues.venueId, vids.length ? vids : [-1]));
      const ids = [...new Set(uv.map((v) => v.userId))];
      rows = ids.length
        ? await db.select({ c: certifications, name: user.name, avatarColor: profiles.avatarColor }).from(certifications).innerJoin(user, eq(user.id, certifications.userId)).innerJoin(profiles, eq(profiles.userId, user.id)).where(inArray(certifications.userId, ids))
        : [];
    } else {
      rows = await db.select({ c: certifications, name: user.name, avatarColor: profiles.avatarColor }).from(certifications).innerJoin(user, eq(user.id, certifications.userId)).innerJoin(profiles, eq(profiles.userId, user.id)).where(eq(certifications.userId, me.id));
    }
    return {
      canEdit: can(me, "compliance", "edit"),
      certs: rows.map((r) => ({
        ...r.c, name: r.name, avatarColor: r.avatarColor,
        state: !r.c.expiresAt ? "valid" : r.c.expiresAt < t ? "expired" : r.c.expiresAt <= soon ? "expiring" : "valid",
      })),
    };
  }),

  saveCert: member
    .input(z.object({ id: z.number().optional(), userId: z.string(), type: z.string().min(1), number: z.string().nullish(), issuedAt: z.string().nullish(), expiresAt: z.string().nullish(), verified: z.boolean() }))
    .handler(async ({ context, input }) => {
      need(context.me, "compliance", "edit");
      const { id, ...rest } = input;
      const vals = { ...rest, number: rest.number || null, issuedAt: rest.issuedAt || null, expiresAt: rest.expiresAt || null };
      if (id) await db.update(certifications).set(vals).where(eq(certifications.id, id));
      else await db.insert(certifications).values(vals);
      return { ok: true };
    }),

  deleteCert: member.input(z.object({ id: z.number() })).handler(async ({ context, input }) => {
    need(context.me, "compliance", "edit");
    await db.delete(certifications).where(and(eq(certifications.id, input.id)));
    return { ok: true };
  }),
};
