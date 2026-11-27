import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";
export type Period = "day" | "week" | "month";
export const useProductSales = (venueId: number | null, date: string, period: Period) => useQuery(orpc.productSales.list.queryOptions({ input: { venueId, date, period } }));
export const useProductPreview = () => useAction(orpc.productSales.preview.mutationOptions(), [], false);
export const useSaveProductSales = () => useAction(orpc.productSales.save.mutationOptions(), [orpc.productSales.key()], false);
export const useProductScan = (jobId: string | null) => useQuery({
  ...orpc.productSales.scanStatus.queryOptions({ input: { jobId: jobId ?? "" } }),
  enabled: !!jobId, retry: false, refetchOnWindowFocus: false,
  refetchInterval: (q) => !q.state.error && (!q.state.data || q.state.data.status === "reading") ? 1800 : false,
});
export const useProductExisting = (venueId: number | null, dates: string[]) => useQuery({
  ...orpc.productSales.existing.queryOptions({ input: { venueId: venueId ?? 0, dates } }),
  enabled: !!venueId && dates.length > 0,
});
