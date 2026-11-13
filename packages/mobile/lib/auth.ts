import { API_URL, client } from "./api";
import { getToken, saveToken } from "./session";
import { queryClient } from "./query-client";
import { unregisterPush } from "./push";

/** Staff sign in with their full legal name (not case-sensitive) — same as the website. */
export async function signIn(fullName: string, password: string) {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/auth/sign-in/username`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ username: fullName.trim().replace(/\s+/g, " "), password }),
    });
  } catch {
    throw new Error("Can't reach OT Group. Check your connection and try again.");
  }
  if (res.status === 401 || res.status === 400) {
    throw new Error("That name and password don't match. Use your full legal name as your administrator entered it.");
  }
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(j?.message ?? "Sign in failed. Please try again.");
  }
  const t = res.headers.get("set-auth-token");
  if (!t) throw new Error("Sign in failed. Please try again.");
  queryClient.clear();
  await saveToken(t);
}

/** Sign out on this phone: stop its alerts, end the session, forget the token. */
export async function signOut() {
  const t = getToken();
  await unregisterPush().catch(() => {});
  if (t) {
    await fetch(`${API_URL}/api/auth/sign-out`, {
      method: "POST",
      headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
      body: "{}",
    }).catch(() => {});
  }
  await saveToken(null);
  queryClient.clear();
}

/** After the server has deleted the account, only forget it locally. */
export async function forgetSession() {
  await saveToken(null);
  queryClient.clear();
}

export { client };
