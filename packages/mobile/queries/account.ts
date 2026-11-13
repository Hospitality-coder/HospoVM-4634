import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc } from "@/lib/api";

export const useAccount = () => useQuery(orpc.account.get.queryOptions());


export function useSetPhone() {
  const qc = useQueryClient();
  return useMutation(orpc.account.setPhone.mutationOptions({ onSuccess: () => qc.invalidateQueries({ queryKey: orpc.account.key() }) }));
}

export function useRemoveDevice() {
  const qc = useQueryClient();
  return useMutation(orpc.account.removeDevice.mutationOptions({ onSuccess: () => qc.invalidateQueries({ queryKey: orpc.account.key() }) }));
}

export function useRemoveAppDevice() {
  const qc = useQueryClient();
  return useMutation(orpc.account.removeAppDevice.mutationOptions({ onSuccess: () => qc.invalidateQueries({ queryKey: orpc.account.key() }) }));
}

export const useChangePassword = () => useMutation(orpc.me.changePassword.mutationOptions());

export const useDeleteMe = () => useMutation(orpc.account.deleteMe.mutationOptions());
