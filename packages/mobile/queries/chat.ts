import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc } from "@/lib/api";
import type { useAccount } from "./account";

export const useChatGroups = (enabled = true) => useQuery({ ...orpc.chat.groups.queryOptions(), refetchInterval: 8000, enabled });

export const useMessages = (groupId: number) =>
  useQuery({ ...orpc.chat.messages.queryOptions({ input: { groupId } }), refetchInterval: 3000, enabled: groupId > 0 });

export const useMembers = (groupId: number) => useQuery({ ...orpc.chat.members.queryOptions({ input: { groupId } }), enabled: groupId > 0 });

type Msg = NonNullable<ReturnType<typeof useMessages>["data"]>[number];

/** Send: the message appears straight away, then the 3-second poll confirms it. */
export function useSendMessage(groupId: number, me: { id: string; name: string; avatarColor: string; position: string }) {
  const qc = useQueryClient();
  const key = orpc.chat.messages.queryKey({ input: { groupId } });
  return useMutation(
    orpc.chat.send.mutationOptions({
      onMutate: async ({ body }) => {
        await qc.cancelQueries({ queryKey: key });
        const prev = qc.getQueryData<Msg[]>(key);
        const temp: Msg = {
          id: -Date.now(), groupId, userId: me.id, body: body.trim(), createdAt: new Date(),
          name: me.name, avatarColor: me.avatarColor, position: me.position, mine: true,
        };
        qc.setQueryData<Msg[]>(key, (old) => [...(old ?? []), temp]);
        return { prev };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.prev),
      onSettled: () => {
        qc.invalidateQueries({ queryKey: key });
        qc.invalidateQueries({ queryKey: orpc.chat.groups.key() });
      },
    }),
  );
}

type Groups = NonNullable<ReturnType<typeof useChatGroups>["data"]>;
type Account = NonNullable<ReturnType<typeof useAccount>["data"]>;

/** Alerts on / muted for one group — flips instantly everywhere it's shown. */
export function useSetMute() {
  const qc = useQueryClient();
  const gk = orpc.chat.groups.queryKey();
  const ak = orpc.account.get.queryKey();
  return useMutation(
    orpc.chat.setMute.mutationOptions({
      onMutate: async ({ groupId, muted }) => {
        await Promise.all([qc.cancelQueries({ queryKey: gk }), qc.cancelQueries({ queryKey: ak })]);
        const pg = qc.getQueryData<Groups>(gk);
        const pa = qc.getQueryData<Account>(ak);
        qc.setQueryData<Groups>(gk, (o) => (o ? { ...o, groups: o.groups.map((g) => (g.id === groupId ? { ...g, muted } : g)) } : o));
        qc.setQueryData<Account>(ak, (o) => (o ? { ...o, groups: o.groups.map((g) => (g.id === groupId ? { ...g, muted } : g)) } : o));
        return { pg, pa };
      },
      onError: (_e, _v, ctx) => {
        qc.setQueryData(gk, ctx?.pg);
        qc.setQueryData(ak, ctx?.pa);
      },
      onSettled: () => {
        qc.invalidateQueries({ queryKey: gk });
        qc.invalidateQueries({ queryKey: ak });
        qc.invalidateQueries({ queryKey: orpc.chat.members.key() });
      },
    }),
  );
}
