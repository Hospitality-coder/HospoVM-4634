import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";

const keys = [orpc.leave.key(), orpc.dashboard.key(), orpc.roster.key()];

export const useLeaveRange = (venueId: number | null, from: string, to: string) => useQuery(orpc.leave.range.queryOptions({ input: { venueId, from, to } }));
export const useLeaveList = (venueId: number | null) => useQuery(orpc.leave.list.queryOptions({ input: { venueId } }));
export const useLeaveRequest = (id: number | null) => useQuery({ ...orpc.leave.get.queryOptions({ input: { id: id ?? 0 } }), enabled: !!id, retry: false });
export const useLeavePending = (enabled: boolean) => useQuery({ ...orpc.leave.pendingCount.queryOptions(), enabled, refetchInterval: 120_000 });
export const useLeaveStaff = (venueId: number, enabled: boolean) => useQuery({ ...orpc.leave.staff.queryOptions({ input: { venueId } }), enabled });
export const useCreateLeave = () => useAction(orpc.leave.create.mutationOptions(), keys, false);
export const useUpdateLeave = () => useAction(orpc.leave.update.mutationOptions(), keys, "Request updated");
export const useCancelLeave = () => useAction(orpc.leave.cancel.mutationOptions(), keys, "Request cancelled");
export const useDecideLeave = () => useAction(orpc.leave.decide.mutationOptions(), keys, false);
