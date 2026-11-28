import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { member } from "../middleware/auth";
import { db } from "../database";
import {
  onboardingAssignments, onboardingHistory, onboardingJourneys, onboardingSteps, onboardingProgress, user, profiles, userVenues,
  milestones, staffMilestones, courses,
} from "../database/schema";
import { need, needAdmin, type Me } from "../lib/permissions";
import { journeyState, refreshAssignment } from "../lib/onboarding";
import { journeyPosition, matchingJourneyStages } from "../../shared/journey-position";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const currentFor = (userId: string) => eq(onboardingAssignments.userId, userId);
const currentStage = (userId: string, journeyId: number) => and(currentFor(userId), eq(onboardingAssignments.journeyId, journeyId));
const target = z.object({ userId: z.string(), journeyId: z.number().int().positive() });
const staleStage = () => new ORPCError("CONFLICT", { message: "The current journey changed. Reopen the review and try again." });

async function nextJourney(store: Tx | typeof db, userId: string, current?: typeof onboardingAssignments.$inferSelect) {
  if (current && current.status !== "approved") return null;
  const [p] = await store.select().from(profiles).where(eq(profiles.userId, userId));
  if (!p?.active) return null;
  const [all, history] = await Promise.all([
    store.select().from(onboardingJourneys).where(eq(onboardingJourneys.active, true)),
    store.select({ journeyId: onboardingHistory.journeyId }).from(onboardingHistory).where(eq(onboardingHistory.userId, userId)),
  ]);
  const stages = matchingJourneyStages(all, p.primaryVenueId, journeyPosition(p.role, p.position));
  const next = current ? stages.find((j) => j.stageOrder > current.stageOrder && j.id !== current.journeyId && !history.some((h) => h.journeyId === j.id)) : stages.find((j) => j.stageOrder === 1);
  if (!next || !(await store.$count(onboardingSteps, eq(onboardingSteps.journeyId, next.id)))) return null;
  return { id: next.id, name: next.name, stageOrder: next.stageOrder };
}

async function assertManages(me: Me, userId: string, level: "view" | "edit" = "view") {
  need(me, "onboarding", level);
  if (me.role === "staff" || me.id === userId) throw new ORPCError("FORBIDDEN");
  if (me.role === "admin") return;
  const [p] = await db.select({ role: profiles.role }).from(profiles).where(eq(profiles.userId, userId));
  if (!p || p.role === "admin") throw new ORPCError("FORBIDDEN");
  const uv = await db.select().from(userVenues).where(eq(userVenues.userId, userId));
  if (!uv.some((v) => me.venueIds.includes(v.venueId))) throw new ORPCError("FORBIDDEN", { message: "Not in your venues." });
}

function publicStep(s: typeof onboardingSteps.$inferSelect, reveal: boolean) {
  return { ...s, quiz: s.quiz?.map((q) => ({ q: q.q, options: q.options, answer: reveal ? q.answer : -1 })) ?? null };
}

export const onboarding = {
  mine: member.handler(async ({ context }) => {
    await refreshAssignment(context.me.id);
    const [fresh] = await db.select().from(onboardingAssignments).where(eq(onboardingAssignments.userId, context.me.id));
    if (!fresh) return null;
    const [j] = await db.select().from(onboardingJourneys).where(eq(onboardingJourneys.id, fresh.journeyId));
    const state = await journeyState(context.me.id, fresh.journeyId);
    const courseList = await db.select({ id: courses.id, title: courses.title }).from(courses);
    let approver: string | null = null;
    if (fresh.approvedBy) {
      const rows = await db.select({ name: user.name }).from(user).where(eq(user.id, fresh.approvedBy));
      approver = rows[0]?.name ?? null;
    }
    return {
      journey: j, isOnboarding: fresh.isOnboarding, stageOrder: fresh.stageOrder, status: fresh.status, note: fresh.note, approvedAt: fresh.approvedAt, approver, startedAt: fresh.startedAt,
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
      if (a.status === "approved") throw new ORPCError("BAD_REQUEST", { message: "Journey already approved." });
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
        if (!st?.courseProgress?.total || st.courseProgress.done < st.courseProgress.total) {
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
      const status = await refreshAssignment(me.id, a.journeyId);
      return { passed: true, score, passMark: s.passMark, status };
    }),

  /* ── Manager / admin review ── */
  queue: member.handler(async ({ context }) => {
    const me = context.me;
    need(me, "onboarding", "view");
    if (me.role === "staff") throw new ORPCError("FORBIDDEN");
    const rows = await db
      .select({ a: onboardingAssignments, id: user.id, name: user.name, role: profiles.role, position: profiles.position, primaryVenueId: profiles.primaryVenueId, avatarColor: profiles.avatarColor, journey: onboardingJourneys.name })
      .from(profiles)
      .innerJoin(user, eq(user.id, profiles.userId))
      .leftJoin(onboardingAssignments, eq(onboardingAssignments.userId, user.id))
      .leftJoin(onboardingJourneys, eq(onboardingJourneys.id, onboardingAssignments.journeyId))
      .where(eq(profiles.active, true));
    const uv = await db.select().from(userVenues);
    const visible = rows.filter((r) => r.id !== me.id && (me.role === "admin" || r.role !== "admin" && uv.some((v) => v.userId === r.id && me.venueIds.includes(v.venueId))));
    const out = [];
    for (const r of visible) {
      const st = r.a ? await journeyState(r.id, r.a.journeyId) : [];
      const cur = st.find((s) => s.status !== "done");
      out.push({
        userId: r.id, name: r.name, position: r.position, primaryVenueId: r.primaryVenueId != null && me.venueIds.includes(r.primaryVenueId) ? r.primaryVenueId : null, avatarColor: r.avatarColor,
        journey: r.journey, status: r.a?.status ?? "unassigned", startedAt: r.a?.startedAt ?? null, approvedAt: r.a?.approvedAt ?? null, isOnboarding: r.a?.isOnboarding ?? false, stageOrder: r.a?.stageOrder ?? null,
        done: st.filter((s) => s.status === "done").length, total: st.length, current: cur?.step.title ?? null,
        venueIds: uv.filter((v) => v.userId === r.id).map((v) => v.venueId),
      });
    }
    const order = { awaiting_approval: 0, in_progress: 1, approved: 2 } as Record<string, number>;
    return out.sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3) || a.name.localeCompare(b.name));
  }),

  review: member.input(z.object({ userId: z.string() })).handler(async ({ context, input }) => {
    await assertManages(context.me, input.userId);
    const [u] = await db.select({ name: user.name, role: profiles.role }).from(user).innerJoin(profiles, eq(user.id, profiles.userId)).where(eq(user.id, input.userId));
    if (!u) throw new ORPCError("NOT_FOUND");
    const [a] = await db.select().from(onboardingAssignments).where(currentFor(input.userId));
    const history = await db.select({ id: onboardingHistory.journeyId, name: onboardingJourneys.name, stageOrder: onboardingHistory.stageOrder, approvedAt: onboardingHistory.approvedAt })
      .from(onboardingHistory).innerJoin(onboardingJourneys, eq(onboardingHistory.journeyId, onboardingJourneys.id)).where(eq(onboardingHistory.userId, input.userId));
    const [j] = a ? await db.select().from(onboardingJourneys).where(eq(onboardingJourneys.id, a.journeyId)) : [];
    const st = a ? await journeyState(input.userId, a.journeyId) : [];
    return {
      user: u, journey: j ?? null, status: a?.status ?? "unassigned", stageOrder: a?.stageOrder ?? null, unlocksStaff: u.role === "staff" && !!a?.isOnboarding, note: a?.note ?? null,
      next: await nextJourney(db, input.userId, a), history: history.sort((x, y) => x.stageOrder - y.stageOrder),
      steps: st.map((s) => ({ id: s.step.id, title: s.step.title, type: s.step.type, status: s.status, score: s.progress?.score ?? null, signature: s.progress?.signature ?? null, completedAt: s.progress?.completedAt ?? null, reviewerNote: s.progress?.reviewerNote ?? null, courseProgress: s.courseProgress })),
    };
  }),

  assign: member.input(target).handler(async ({ context, input }) => {
    await assertManages(context.me, input.userId, "edit");
    await db.transaction(async (tx) => {
      const [a] = await tx.select().from(onboardingAssignments).where(currentFor(input.userId));
      const next = await nextJourney(tx, input.userId, a);
      if (next?.id !== input.journeyId) throw new ORPCError("CONFLICT", { message: "Only the next stage in this person's path can be assigned, after approval of their current stage." });
      const stage = { journeyId: next.id, stageOrder: next.stageOrder, isOnboarding: next.stageOrder === 1, status: "in_progress", approvedBy: null, approvedAt: null, note: null, startedAt: new Date() } as const;
      if (a) {
        const { status: _status, ...history } = a;
        await tx.insert(onboardingHistory).values(history);
        await tx.update(onboardingAssignments).set(stage).where(currentStage(input.userId, a.journeyId));
      } else await tx.insert(onboardingAssignments).values({ userId: input.userId, ...stage });
    });
    return { ok: true };
  }),

  approve: member.input(target.extend({ note: z.string().max(2000).nullish() })).handler(async ({ context, input }) => {
    await assertManages(context.me, input.userId, "edit");
    await db.transaction(async (tx) => {
      const [changed] = await tx.update(onboardingAssignments).set({ status: "approved", approvedBy: context.me.id, approvedAt: new Date(), note: input.note ?? null })
        .where(and(currentStage(input.userId, input.journeyId), eq(onboardingAssignments.status, "awaiting_approval"))).returning({ isOnboarding: onboardingAssignments.isOnboarding });
      if (!changed) throw staleStage();
      if (!changed.isOnboarding) return;
      const [m] = await tx.select().from(milestones).where(eq(milestones.title, "Onboarding complete"));
      if (m) {
        await tx.insert(staffMilestones).values({ userId: input.userId, milestoneId: m.id, status: "completed", progress: 100, signedOffBy: context.me.id })
          .onConflictDoUpdate({ target: [staffMilestones.userId, staffMilestones.milestoneId], set: { status: "completed", progress: 100, signedOffBy: context.me.id, updatedAt: new Date() } });
      }
    });
    return { ok: true };
  }),

  sendBack: member.input(target.extend({ stepId: z.number(), note: z.string().trim().min(1).max(2000) })).handler(async ({ context, input }) => {
    await assertManages(context.me, input.userId, "edit");
    await db.transaction(async (tx) => {
      const [step] = await tx.select().from(onboardingSteps).where(and(eq(onboardingSteps.id, input.stepId), eq(onboardingSteps.journeyId, input.journeyId)));
      const [a] = await tx.select().from(onboardingAssignments).where(currentStage(input.userId, input.journeyId));
      if (!step || !a || a.status === "approved") throw staleStage();
      await tx.insert(onboardingProgress).values({ userId: input.userId, stepId: input.stepId, status: "returned", reviewerNote: input.note })
        .onConflictDoUpdate({ target: [onboardingProgress.userId, onboardingProgress.stepId], set: { status: "returned", reviewerNote: input.note } });
      await tx.update(onboardingAssignments).set({ status: "in_progress" }).where(currentStage(input.userId, input.journeyId));
    });
    return { ok: true };
  }),

  restart: member.input(target).handler(async ({ context, input }) => {
    await assertManages(context.me, input.userId, "edit");
    await db.transaction(async (tx) => {
      const [a] = await tx.select().from(onboardingAssignments).where(currentStage(input.userId, input.journeyId));
      if (!a || a.status === "approved") throw staleStage();
      const ids = tx.select({ id: onboardingSteps.id }).from(onboardingSteps).where(eq(onboardingSteps.journeyId, input.journeyId));
      await tx.delete(onboardingProgress).where(and(eq(onboardingProgress.userId, input.userId), inArray(onboardingProgress.stepId, ids)));
      await tx.update(onboardingAssignments).set({ status: "in_progress", startedAt: new Date() }).where(currentStage(input.userId, input.journeyId));
    });
    return { ok: true };
  }),

  /** Active starting journeys for the account-creation picker. */
  journeys: member.handler(async ({ context }) => {
    needAdmin(context.me);
    const js = await db.select().from(onboardingJourneys).where(and(eq(onboardingJourneys.active, true), eq(onboardingJourneys.stageOrder, 1)));
    const ids = js.map((j) => j.id);
    const steps = ids.length ? await db.select().from(onboardingSteps).where(inArray(onboardingSteps.journeyId, ids)) : [];
    return js.filter((j) => j.venueId == null || context.me.venueIds.includes(j.venueId)).map((j) => ({ ...j, steps: steps.filter((s) => s.journeyId === j.id).length }));
  }),
};
