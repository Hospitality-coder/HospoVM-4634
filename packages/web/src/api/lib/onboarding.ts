import { and, eq, inArray } from "drizzle-orm";
import { db } from "../database";
import { onboardingSteps, onboardingProgress, onboardingAssignments, courseModules, moduleCompletions } from "../database/schema";

/** Returns steps for a journey with a user's state, auto-syncing course steps. */
export async function journeyState(userId: string, journeyId: number) {
  const steps = (await db.select().from(onboardingSteps).where(eq(onboardingSteps.journeyId, journeyId))).sort((a, b) => a.sortOrder - b.sortOrder);
  const prog = await db.select().from(onboardingProgress).where(eq(onboardingProgress.userId, userId));
  const courseIds = steps.map((s) => s.courseId).filter((x): x is number => !!x);
  const mods = courseIds.length ? await db.select().from(courseModules).where(inArray(courseModules.courseId, courseIds)) : [];
  const done = await db.select().from(moduleCompletions).where(eq(moduleCompletions.userId, userId));
  return steps.map((s) => {
    const p = prog.find((x) => x.stepId === s.id);
    let courseProgress: { done: number; total: number } | null = null;
    if (s.type === "course" && s.courseId) {
      const cm = mods.filter((m) => m.courseId === s.courseId);
      courseProgress = { done: cm.filter((m) => done.some((d) => d.moduleId === m.id)).length, total: cm.length };
    }
    const courseDone = !!courseProgress && courseProgress.total > 0 && courseProgress.done === courseProgress.total;
    const status = p?.status === "returned" ? "returned" : p?.status === "done" || courseDone ? "done" : "todo";
    return { step: s, progress: p ?? null, status, courseProgress };
  });
}

/** Moves the assignment to awaiting approval once every required step is done. */
export async function refreshAssignment(userId: string) {
  const [a] = await db.select().from(onboardingAssignments).where(eq(onboardingAssignments.userId, userId));
  if (!a || a.status === "approved") return a?.status;
  const state = await journeyState(userId, a.journeyId);
  const complete = state.length > 0 && state.every((s) => !s.step.required || s.status === "done");
  const next = complete ? "awaiting_approval" : "in_progress";
  if (next !== a.status) await db.update(onboardingAssignments).set({ status: next }).where(and(eq(onboardingAssignments.userId, userId)));
  return next;
}
