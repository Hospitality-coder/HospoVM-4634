import { Autumn } from "autumn-js";
import { eq } from "drizzle-orm";
import { db } from "../database";
import { workspace, user } from "../database/schema";
import { isFreePlan } from "../../shared/pricing";
import { publicEmail } from "../../shared/identity";

export const PLAN_ID = "group_pro";
export const autumn = new Autumn();

let cache: { at: number; active: boolean } | null = null;

export async function getWorkspace() {
  const [ws] = await db.select().from(workspace).where(eq(workspace.id, 1));
  return ws;
}

export function clearAccessCache() {
  cache = null;
}

/** Is the group's subscription (or a redeemed code) active? */
export async function hasSubscription(ownerId: string): Promise<boolean> {
  try {
    const [owner] = await db.select().from(user).where(eq(user.id, ownerId));
    const c = await autumn.customers.getOrCreate({
      customerId: ownerId,
      name: owner?.name,
      email: publicEmail(owner?.email) ?? undefined,
    });
    return c.subscriptions.some((s) => s.planId === PLAN_ID && s.status === "active");
  } catch (e) {
    console.error("[billing] customer lookup failed", e);
    return false;
  }
}

export async function workspaceAccess(): Promise<{ active: boolean; mode: string }> {
  // Base plan is $0: the whole group is open, no paywall.
  if (isFreePlan()) return { active: true, mode: "free" };
  const ws = await getWorkspace();
  if (!ws) return { active: false, mode: "none" };
  if (ws.accessMode === "code") return { active: true, mode: "code" };
  if (cache && Date.now() - cache.at < 60_000) return { active: cache.active, mode: cache.active ? "subscription" : "none" };
  const active = ws.ownerUserId ? await hasSubscription(ws.ownerUserId) : false;
  cache = { at: Date.now(), active };
  if (active && ws.accessMode !== "subscription") {
    await db.update(workspace).set({ accessMode: "subscription", accessGrantedAt: new Date() }).where(eq(workspace.id, 1));
  }
  return { active, mode: active ? "subscription" : "none" };
}
