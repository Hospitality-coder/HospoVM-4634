import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";

export const useDashboard = (venueId: number | null) => useQuery(orpc.dashboard.group.queryOptions({ input: { venueId } }));
export const useSales = (venueId: number | null, from?: string, to?: string) => useQuery(orpc.sales.list.queryOptions({ input: { venueId, from, to } }));
export const useSaveSales = () => useAction(orpc.sales.save.mutationOptions(), [orpc.sales.key(), orpc.dashboard.key()], "Sales saved");
