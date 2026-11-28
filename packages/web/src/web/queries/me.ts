import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";

export function useMeQuery() {
  return useQuery(orpc.me.get.queryOptions({ staleTime: 30_000, refetchOnWindowFocus: "always", retry: false }));
}
export function useChangePassword() {
  return useAction(orpc.me.changePassword.mutationOptions(), [orpc.me.key()], "Password updated");
}
