import { and, eq, inArray } from "drizzle-orm";
import { db } from "../database";
import { account, profiles, session } from "../database/schema";
import { auth } from "../auth";
import { getSetting } from "./permissions";
import { DEFAULT_PASSWORD_POLICY, type PasswordPolicy } from "../../shared/passwords";

export async function getPasswordPolicy(): Promise<PasswordPolicy> {
  return { ...DEFAULT_PASSWORD_POLICY, ...(await getSetting<Partial<PasswordPolicy>>("passwordPolicy", {})) };
}

/**
 * Admin sets a password directly (no current password needed). Admin-chosen
 * passwords skip Better Auth's length rule, so the floor is enforced by zod in the routes.
 */
export async function setPasswords(userIds: string[], password: string, opts: { requireChange: boolean; signOut: boolean }) {
  if (!userIds.length) return 0;
  const ctx = await auth.$context;
  const hash = await ctx.password.hash(password);
  await db.update(account).set({ password: hash, updatedAt: new Date() }).where(and(inArray(account.userId, userIds), eq(account.providerId, "credential")));
  await db.update(profiles).set({ mustChangePassword: opts.requireChange }).where(inArray(profiles.userId, userIds));
  if (opts.signOut) await db.delete(session).where(inArray(session.userId, userIds));
  return userIds.length;
}

