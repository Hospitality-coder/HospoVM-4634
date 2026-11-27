import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";

export const useTakingsPreview = () => useAction(orpc.sales.previewImport.mutationOptions(), [], false);
export const useSaveTakingsImport = () => useAction(orpc.sales.saveImport.mutationOptions(), [orpc.sales.key(), orpc.dashboard.key()], false);
export const useTakingsScan = (jobId: string | null) => useQuery({
  ...orpc.sales.importStatus.queryOptions({ input: { jobId: jobId ?? "" } }),
  enabled: !!jobId, retry: false, refetchOnWindowFocus: false,
  refetchInterval: (q) => !q.state.error && (!q.state.data || q.state.data.status === "reading") ? 1800 : false,
});
export const useTakingsExisting = (venueId: number, dates: string[]) => useQuery({
  ...orpc.sales.importExisting.queryOptions({ input: { venueId, dates } }),
  enabled: dates.length > 0, staleTime: 0,
});
