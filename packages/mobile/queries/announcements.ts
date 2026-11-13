import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc } from "@/lib/api";

export const useAnnouncements = (enabled = true) => useQuery({ ...orpc.announcements.list.queryOptions(), enabled, refetchInterval: 60_000 });

type List = NonNullable<ReturnType<typeof useAnnouncements>["data"]>;

/** Mark as read — the unread dot clears immediately. */
export function useMarkRead() {
  const qc = useQueryClient();
  const key = orpc.announcements.list.queryKey();
  return useMutation(
    orpc.announcements.markRead.mutationOptions({
      onMutate: async ({ ids }) => {
        await qc.cancelQueries({ queryKey: key });
        const prev = qc.getQueryData<List>(key);
        qc.setQueryData<List>(key, (o) => (o ? { ...o, items: o.items.map((a) => (ids.includes(a.id) ? { ...a, read: true } : a)) } : o));
        return { prev };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.prev),
      onSettled: () => qc.invalidateQueries({ queryKey: key }),
    }),
  );
}
