import { ORPCError } from "@orpc/server";
import { base } from "../__core/app";
import { auth } from "../auth";
import { loadMe } from "../lib/permissions";
import { workspaceAccess } from "../lib/billing";

/** Signed-in user with an active profile (no billing check). */
export const authed = base.use(async ({ context, next }) => {
  const session = await auth.api.getSession({ headers: context.headers });
  if (!session) throw new ORPCError("UNAUTHORIZED");
  const me = await loadMe(session.user);
  if (!me) throw new ORPCError("UNAUTHORIZED", { message: "Account inactive." });
  return next({ context: { user: session.user, me } });
});

/** Signed in AND the group subscription / access code is active. */
export const member = authed.use(async ({ context, next }) => {
  const access = await workspaceAccess();
  if (!access.active) {
    throw new ORPCError("PAYMENT_REQUIRED", { status: 402, message: "Subscription inactive." });
  }
  if (context.me.mustChangePassword) {
    throw new ORPCError("PRECONDITION_FAILED", { status: 412, message: "Change your password first." });
  }
  return next();
});
