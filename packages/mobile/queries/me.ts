import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/lib/api";
import { useToken } from "@/lib/session";

export type Me = NonNullable<ReturnType<typeof useMe>["data"]>;
export type Level = "none" | "view" | "edit";

export function useMe() {
  const token = useToken();
  return useQuery({ ...orpc.me.get.queryOptions(), enabled: !!token, staleTime: 60_000 });
}

export function can(me: Me | undefined, mod: string, level: Exclude<Level, "none"> = "view") {
  const v = (me?.perms as Record<string, Level> | undefined)?.[mod] ?? "none";
  return level === "view" ? v !== "none" : v === "edit";
}
