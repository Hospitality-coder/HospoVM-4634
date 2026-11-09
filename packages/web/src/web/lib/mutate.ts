import { useMutation, useQueryClient, type UseMutationOptions } from "@tanstack/react-query";
import { toast } from "./toast";
import { errMsg } from "./api";

/**
 * Wraps oRPC mutationOptions: invalidates the given query keys on success and
 * shows a toast. `success` false = silent.
 */
export function useAction<TData, TVars>(
  options: UseMutationOptions<TData, Error, TVars>,
  keys: readonly (readonly unknown[])[],
  success: string | false = "Saved",
) {
  const qc = useQueryClient();
  return useMutation<TData, Error, TVars>({
    ...options,
    onSuccess: async (...args) => {
      await Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: k })));
      if (success) toast(success);
      options.onSuccess?.(...args);
    },
    onError: (e) => toast(errMsg(e), "err"),
  });
}
