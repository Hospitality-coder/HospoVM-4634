import Constants from "expo-constants";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import type { AppRouterClient } from "@template/web";
import { getToken } from "./session";

const rawUrl: string = Constants.expoConfig?.extra?.apiUrl ?? process.env.EXPO_PUBLIC_API_URL ?? "";

/** The OT Group website / API address, without a trailing slash. */
export const API_URL = rawUrl.replace(/\/+$/, "");

const link = new RPCLink({
  url: `${API_URL}/api/rpc`,
  headers: () => {
    const t = getToken();
    return t ? { authorization: `Bearer ${t}` } : {};
  },
});

/** Direct typed client: await client.me.get() */
export const client: AppRouterClient = createORPCClient(link);

/** TanStack Query helpers: useQuery(orpc.me.get.queryOptions()) */
export const orpc = createTanstackQueryUtils(client);

/** oRPC error code (UNAUTHORIZED, FORBIDDEN, …) or "" */
export function errCode(e: unknown): string {
  return (e as { code?: string } | null)?.code ?? "";
}

/** A readable message for any API / network error. */
export function errMessage(e: unknown): string {
  if (!e) return "";
  const m = (e as { message?: string }).message ?? "";
  if (/network|fetch|Failed to fetch/i.test(m)) return "Can't reach OT Group. Check your connection and try again.";
  return m || "Something went wrong. Please try again.";
}
