import { useEffect, useRef } from "react";
import { router, useRootNavigationState, useSegments } from "expo-router";
import { useToken } from "@/lib/session";
import { useMe } from "@/queries/me";
import { errCode } from "@/lib/api";
import { forgetSession } from "@/lib/auth";
import { registerPush, useNotificationTaps } from "@/lib/push";

/**
 * Keeps people on the right screen:
 * signed out → sign in · temporary password → change it · workspace paused → contact admin.
 * Once signed in it turns on phone alerts and opens notifications that were tapped.
 */
export function SessionGuard() {
  const token = useToken();
  const me = useMe();
  const segments = useSegments() as string[];
  const nav = useRootNavigationState();
  const first = segments[0] ?? "";
  const pushDone = useRef<string | null>(null);

  const code = errCode(me.error);
  useEffect(() => {
    if (code === "UNAUTHORIZED") forgetSession();
  }, [code]);

  const ready = !!nav?.key;
  const mustChange = !!me.data?.mustChangePassword || code === "PRECONDITION_FAILED";
  const paused = me.data ? !me.data.workspace.active : code === "PAYMENT_REQUIRED";

  useEffect(() => {
    if (!ready || token === undefined) return;
    const publicScreen = first === "login";
    if (!token) {
      if (!publicScreen) router.replace("/login");
      return;
    }
    if (publicScreen) {
      router.replace("/");
      return;
    }
    if (mustChange && first !== "change-password") router.replace("/change-password");
    else if (!mustChange && paused && first !== "unavailable") router.replace("/unavailable");
    else if (!paused && first === "unavailable") router.replace("/");
  }, [ready, token, first, mustChange, paused]);

  const signedIn = !!token && !!me.data && !mustChange;
  useNotificationTaps(signedIn);
  useEffect(() => {
    if (!signedIn || !me.data || pushDone.current === me.data.id) return;
    pushDone.current = me.data.id;
    registerPush(true).catch(() => {});
  }, [signedIn, me.data]);
  useEffect(() => {
    if (!token) pushDone.current = null;
  }, [token]);

  return null;
}
