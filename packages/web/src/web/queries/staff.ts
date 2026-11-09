import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";

const keys = [orpc.staff.key()];
export const useStaffList = (venueId: number | null) => useQuery(orpc.staff.list.queryOptions({ input: { venueId } }));
export const useStaffMember = (id: string) => useQuery(orpc.staff.get.queryOptions({ input: { id } }));
export const useMilestones = () => useQuery(orpc.staff.milestones.queryOptions());
export const useUpdateMilestone = () => useAction(orpc.staff.updateMilestone.mutationOptions(), keys, "Progress updated");
export const useUpdateProfile = () => useAction(orpc.staff.updateProfile.mutationOptions(), keys, "Profile saved");
export const useSaveMilestone = () => useAction(orpc.staff.saveMilestone.mutationOptions(), keys, "Milestone saved");
export const useDeleteMilestone = () => useAction(orpc.staff.deleteMilestone.mutationOptions(), keys, "Milestone removed");
