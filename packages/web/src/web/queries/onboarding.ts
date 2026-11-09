import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";

const keys = [orpc.onboarding.key(), orpc.onboardingAdmin.key(), orpc.dashboard.key(), orpc.staff.key()];
export const useMyJourney = () => useQuery(orpc.onboarding.mine.queryOptions());
export const useCompleteStep = () => useAction(orpc.onboarding.completeStep.mutationOptions(), [...keys, orpc.me.key()], false);
export const useOnboardingQueue = () => useQuery(orpc.onboarding.queue.queryOptions());
export const useOnboardingReview = (userId: string | null) =>
  useQuery({ ...orpc.onboarding.review.queryOptions({ input: { userId: userId ?? "" } }), enabled: !!userId });
export const useApproveOnboarding = () => useAction(orpc.onboarding.approve.mutationOptions(), keys, "Onboarding approved — app unlocked");
export const useSendBack = () => useAction(orpc.onboarding.sendBack.mutationOptions(), keys, "Sent back with note");
export const useRestartOnboarding = () => useAction(orpc.onboarding.restart.mutationOptions(), keys, "Onboarding restarted");
export const useJourneyOptions = () => useQuery(orpc.onboarding.journeys.queryOptions());

/* Admin builder */
export const useJourneysAdmin = () => useQuery(orpc.onboardingAdmin.list.queryOptions());
export const useBuilderCourses = () => useQuery(orpc.onboardingAdmin.courses.queryOptions());
export const useSaveJourney = () => useAction(orpc.onboardingAdmin.saveJourney.mutationOptions(), keys, "Journey saved");
export const useJourneyActive = () => useAction(orpc.onboardingAdmin.setActive.mutationOptions(), keys, "Journey updated");
export const useDuplicateJourney = () => useAction(orpc.onboardingAdmin.duplicate.mutationOptions(), keys, "Journey duplicated");
export const useDeleteJourney = () => useAction(orpc.onboardingAdmin.deleteJourney.mutationOptions(), keys, "Journey deleted");
export const useSaveStep = () => useAction(orpc.onboardingAdmin.saveStep.mutationOptions(), keys, "Step saved");
export const useDeleteStep = () => useAction(orpc.onboardingAdmin.deleteStep.mutationOptions(), keys, "Step removed");
export const useReorderSteps = () => useAction(orpc.onboardingAdmin.reorder.mutationOptions(), keys, false);
