import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc } from "@/lib/api";

export const useTodayChecklists = (venueId: number | null) =>
  useQuery({ ...orpc.checklists.today.queryOptions({ input: { venueId: venueId ?? 0 } }), enabled: !!venueId, refetchInterval: 30_000 });

type Today = NonNullable<ReturnType<typeof useTodayChecklists>["data"]>;
type Answer = "yes" | "no" | "na";

/** Save answers (draft or submit). Ticks show instantly; the server confirms in the background. */
export function useSaveRun(venueId: number) {
  const qc = useQueryClient();
  const key = orpc.checklists.today.queryKey({ input: { venueId } });
  return useMutation(
    orpc.checklists.saveRun.mutationOptions({
      onMutate: async ({ checklistId, answers, submit }) => {
        await qc.cancelQueries({ queryKey: key });
        const prev = qc.getQueryData<Today>(key);
        qc.setQueryData<Today>(key, (o) =>
          o
            ? {
                ...o,
                items: o.items.map((c) =>
                  c.id === checklistId
                    ? {
                        ...c,
                        run: {
                          ...(c.run ?? { id: -1, checklistId, venueId, date: o.date, userId: null, submittedAt: null, by: null }),
                          answers: answers as Record<string, Answer>,
                          status: submit ? "submitted" : (c.run?.status ?? "draft"),
                        },
                      }
                    : c,
                ),
              }
            : o,
        );
        return { prev };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.prev),
      onSettled: () => qc.invalidateQueries({ queryKey: key }),
    }),
  );
}
