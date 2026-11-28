import { z } from "zod";
import { eq, inArray } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import {
  onboardingAssignments, onboardingJourneys, onboardingSteps, onboardingProgress, user, profiles, userVenues,
  milestones, staffMilestones, courses,
} from "../database/schema";
import { need, type Me } from "../lib/permissions";
import { journeyState, refreshAssignment } from "../lib/onboarding";

async function assertManages(me: Me, userId: string) {
  need(me, "onboarding", "view");
  if (me.role === "admin") return;
  const uv = await db.select().from(userVenues).where(eq(userVenues.userId, userId));
  if (!uv.some((v) => me.venueIds.includes(v.venueId))) throw new ORPCError("FORBIDDEN", { message: "Not in your venues." });
}

function publicStep(s: typeof onboardingSteps.$inferSelect, reveal: boolean) {
  return { ...s, quiz: s.quiz?.map((q) => ({ q: q.q, options: q.options, answer: reveal ? q.answer : -1 })) ?? null };
}

export const onboarding = {
  mine: member.handler(async ({ context }) => {
    const [a] = await db.select().from(onboardingAssignments).where(eq(onboardingAssignments.userId, context.me.id));
    if (!a) return null;
    await refreshAssignment(context.me.id);
    const [fresh] = await db.select().from(onboardingAssignments).where(eq(onboardingAssignments.userId, context.me.id));
    const [j] = await db.select().from(onboardingJourneys).where(eq(onboardingJourneys.id, a.journeyId));
    const state = await journeyState(context.me.id, a.journeyId);
    const courseList = await db.select({ id: courses.id, title: courses.title }).from(courses);
    let approver: string | null = null;
    if (fresh.approvedBy) {
      const rows = await db.select({ name: user.name }).from(user).where(eq(user.id, fresh.approvedBy));
      approver = rows[0]?.name ?? null;
    }
    return {
      journey: j, status: fresh.status, note: fresh.note, approvedAt: fresh.approvedAt, approver, startedAt: fresh.startedAt,
      steps: state.map((s) => ({
        ...publicStep(s.step, false), status: s.status, score: s.progress?.score ?? null,
        signature: s.progress?.signature ?? null, reviewerNote: s.progress?.reviewerNote ?? null,
        completedAt: s.progress?.completedAt ?? null, courseProgress: s.courseProgress,
        courseTitle: courseList.find((c) => c.id === s.step.courseId)?.title ?? null,
      })),
    };
  }),

  completeStep: member
    .input(z.object({ stepId: z.number(), answers: z.array(z.number()).optional(), signature: z.string().optional() }))
    .handler(async ({ context, input }) => {
      const me = context.me;
      const [a] = await db.select().from(onboardingAssignments).where(eq(onboardingAssignments.userId, me.id));
      const [s] = await db.select().from(onboardingSteps).where(eq(onboardingSteps.id, input.stepId));
      if (!a || !s || s.journeyId !== a.journeyId) throw new ORPCError("NOT_FOUND");
      if (a.status === "approved") throw new ORPCError("BAD_REQUEST", { message: "Onboarding already approved." });
      let score: number | null = null;
      let signature: string | null = null;
      if (s.type === "quiz") {
        const qs = s.quiz ?? [];
        const ans = input.answers ?? [];
        const right = qs.filter((q, i) => ans[i] === q.answer).length;
        score = qs.length ? Math.round((right / qs.length) * 100) : 100;
        if (score < s.passMark) return { passed: false, score, passMark: s.passMark, status: a.status };
      }
      if (s.type === "acknowledge") {
        signature = (input.signature ?? "").trim();
        if (signature.length < 3) throw new ORPCError("BAD_REQUEST", { message: "Type your full name to sign." });
      }
      if (s.type === "course") {
        const st = (await journeyState(me.id, a.journeyId)).find((x) => x.step.id === s.id);
        if (st?.courseProgress && st.courseProgress.done < st.courseProgress.total) {
          throw new ORPCError("BAD_REQUEST", { message: "Finish every module of the course first." });
        }
      }
      await db
        .insert(onboardingProgress)
        .values({ userId: me.id, stepId: s.id, status: "done", score, signature })
        .onConflictDoUpdate({
          target: [onboardingProgress.userId, onboardingProgress.stepId],
          set: { status: "done", score, signature, reviewerNote: null, completedAt: new Date() },
        });
      const status = await refreshAssignment(me.id);
      return { passed: true, score, passMark: s.passMark, status };
    }),

  /* ── Manager / admin review ── */
  queue: member.handler(async ({ context }) => {
    const me = context.me;
    need(me, "onboarding", "view");
    const rows = await db
      .select({ a: onboardingAssignments, name: user.name, email: user.email, position: profiles.position, primaryVenueId: profiles.primaryVenueId, avatarColor: profiles.avatarColor, journey: onboardingJourneys.name })
      .from(onboardingAssignments)
      .innerJoin(user, eq(user.id, onboardingAssignments.userId))
      .innerJoin(profiles, eq(profiles.userId, user.id))
      .innerJoin(onboardingJourneys, eq(onboardingJourneys.id, onboardingAssignments.journeyId));
    const uv = await db.select().from(userVenues);
    const visible = rows.filter((r) => me.role === "admin" || uv.some((v) => v.userId === r.a.userId && me.venueIds.includes(v.venueId)));
    const out = [];
    for (const r of visible) {
      const st = await journeyState(r.a.userId, r.a.journeyId);
      const cur = st.find((s) => s.status !== "done");
      out.push({
        userId: r.a.userId, name: r.name, email: r.email, position: r.position, primaryVenueId: r.primaryVenueId != null && me.venueIds.includes(r.primaryVenueId) ? r.primaryVenueId : null, avatarColor: r.avatarColor,
        journey: r.journey, status: r.a.status, startedAt: r.a.startedAt, approvedAt: r.a.approvedAt,
        done: st.filter((s) => s.status === "done").length, total: st.length, current: cur?.step.title ?? null,
        venueIds: uv.filter((v) => v.userId === r.a.userId).map((v) => v.venueId),
      });
    }
    const order = { awaiting_approval: 0, in_progress: 1, approved: 2 } as Record<string, number>;
    return out.sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3));
  }),

  review: member.input(z.object({ userId: z.string() })).handler(async ({ context, input }) => {
    await assertManages(context.me, input.userId);
    const [a] = await db.select().from(onboardingAssignments).where(eq(onboardingAssignments.userId, input.userId));
    if (!a) throw new ORPCError("NOT_FOUND");
    const [u] = await db.select({ name: user.name, email: user.email }).from(user).where(eq(user.id, input.userId));
    const [j] = await db.select().from(onboardingJourneys).where(eq(onboardingJourneys.id, a.journeyId));
    const st = await journeyState(input.userId, a.journeyId);
    return {
      user: u, journey: j, status: a.status, note: a.note,
      steps: st.map((s) => ({ id: s.step.id, title: s.step.title, type: s.step.type, status: s.status, score: s.progress?.score ?? null, signature: s.progress?.signature ?? null, completedAt: s.progress?.completedAt ?? null, reviewerNote: s.progress?.reviewerNote ?? null, courseProgress: s.courseProgress })),
    };
  }),

  approve: member.input(z.object({ userId: z.string(), note: z.string().nullish() })).handler(async ({ context, input }) => {
    need(context.me, "onboarding", "edit");
    await assertManages(context.me, input.userId);
    await db.update(onboardingAssignments).set({ status: "approved", approvedBy: context.me.id, approvedAt: new Date(), note: input.note ?? null }).where(eq(onboardingAssignments.userId, input.userId));
    const [m] = await db.select().from(milestones).where(eq(milestones.title, "Onboarding complete"));
    if (m) {
      await db.insert(staffMilestones).values({ userId: input.userId, milestoneId: m.id, status: "completed", progress: 100, signedOffBy: context.me.id })
        .onConflictDoUpdate({ target: [staffMilestones.userId, staffMilestones.milestoneId], set: { status: "completed", progress: 100, signedOffBy: context.me.id, updatedAt: new Date() } });
    }
    return { ok: true };
  }),

  sendBack: member
    .input(z.object({ userId: z.string(), stepId: z.number(), note: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      need(context.me, "onboarding", "edit");
      await assertManages(context.me, input.userId);
      await db.insert(onboardingProgress).values({ userId: input.userId, stepId: input.stepId, status: "returned", reviewerNote: input.note })
        .onConflictDoUpdate({ target: [onboardingProgress.userId, onboardingProgress.stepId], set: { status: "returned", reviewerNote: input.note } });
      await db.update(onboardingAssignments).set({ status: "in_progress", approvedAt: null, approvedBy: null }).where(eq(onboardingAssignments.userId, input.userId));
      return { ok: true };
    }),

  restart: member.input(z.object({ userId: z.string() })).handler(async ({ context, input }) => {
    need(context.me, "onboarding", "edit");
    await assertManages(context.me, input.userId);
    await db.delete(onboardingProgress).where(eq(onboardingProgress.userId, input.userId));
    await db.update(onboardingAssignments).set({ status: "in_progress", approvedAt: null, approvedBy: null, startedAt: new Date() }).where(eq(onboardingAssignments.userId, input.userId));
    return { ok: true };
  }),

  /** Journeys list for pickers (admin builder uses onboardingAdmin). */
  journeys: member.handler(async ({ context }) => {
    need(context.me, "onboarding", "view");
    const js = await db.select().from(onboardingJourneys).where(eq(onboardingJourneys.active, true));
    const ids = js.map((j) => j.id);
    const steps = ids.length ? await db.select().from(onboardingSteps).where(inArray(onboardingSteps.journeyId, ids)) : [];
    const assigns = await db.select().from(onboardingAssignments);
    return js.map((j) => ({ ...j, steps: steps.filter((s) => s.journeyId === j.id).length, people: assigns.filter((a) => a.journeyId === j.id).length }));
  }),
};

