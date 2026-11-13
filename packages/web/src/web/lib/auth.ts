import { createAuthClient } from "better-auth/react";
import { usernameClient } from "better-auth/client/plugins";
import { inApp, postToApp } from "./app-mode";

const TOKEN_KEY = "otg_bearer";

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setToken(token: string) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

export const authClient = createAuthClient({
  baseURL: window.location.origin,
  basePath: "/api/auth",
  plugins: [usernameClient()],
  fetchOptions: {
    auth: { type: "Bearer", token: () => getToken() },
    onSuccess: (ctx) => {
      const t = ctx.response.headers.get("set-auth-token");
      if (t) setToken(t);
    },
  },
});

/** Staff sign in with their full legal name (not case-sensitive). */
export async function signIn(fullName: string, password: string) {
  const res = await authClient.signIn.username({ username: fullName.trim().replace(/\s+/g, " "), password });
  if (res.error) {
    const code = res.error.code ?? "";
    if (res.error.status === 401 || code.includes("INVALID")) throw new Error("That name and password don't match. Use your full legal name as your administrator entered it.");
    throw new Error(res.error.message ?? "Sign in failed");
  }
  return res.data;
}

export async function signOut() {
  if (inApp) {
    // The phone app ends the session itself, after it has stopped this phone's alerts.
    setToken("");
    postToApp({ type: "signout" });
    return;
  }
  try {
    await authClient.signOut();
  } finally {
    setToken("");
    if (inApp) postToApp({ type: "signout" });
    else window.location.href = "/login";
  }
}
