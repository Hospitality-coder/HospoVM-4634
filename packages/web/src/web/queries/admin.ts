import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";

const keys = [orpc.adminUsers.key(), orpc.staff.key(), orpc.onboarding.key()];
export const useUsers = () => useQuery(orpc.adminUsers.list.queryOptions());
export const useUser = (id: string | null) => useQuery({ ...orpc.adminUsers.get.queryOptions({ input: { id: id ?? "" } }), enabled: !!id });
export const useCreateUser = () => useAction(orpc.adminUsers.create.mutationOptions(), keys, "Account created");
export const useUpdateUser = () => useAction(orpc.adminUsers.update.mutationOptions(), keys, "Account updated");
export const useSetPermissions = () => useAction(orpc.adminUsers.setPermissions.mutationOptions(), keys, "Permissions saved");
export const useResetPassword = () => useAction(orpc.adminUsers.resetPassword.mutationOptions(), keys, "Password updated");
export const useBulkSetPassword = () => useAction(orpc.adminUsers.bulkSetPassword.mutationOptions(), keys, false);
export const useSetPasswordPolicy = () => useAction(orpc.adminSettings.setPasswordPolicy.mutationOptions(), [orpc.adminSettings.key()], "Password settings saved");
export const useSetActive = () => useAction(orpc.adminUsers.setActive.mutationOptions(), keys, "Account updated");
export const usePurgeUser = () => useAction(orpc.adminUsers.purge.mutationOptions(), keys, "Removed permanently");
export const useDirectory = () => useQuery(orpc.adminUsers.directory.queryOptions());

export const useSettings = () => useQuery(orpc.adminSettings.get.queryOptions());
export const useSetRoleDefaults = () => useAction(orpc.adminSettings.setRoleDefaults.mutationOptions(), [orpc.adminSettings.key(), orpc.me.key()], "Role defaults saved");
export const useSetModules = () => useAction(orpc.adminSettings.setModulesEnabled.mutationOptions(), [orpc.adminSettings.key(), orpc.me.key()], "Modules updated");
export const useVenuesAdmin = () => useQuery(orpc.adminSettings.venues.queryOptions());
export const useUpdateVenue = () => useAction(orpc.adminSettings.updateVenue.mutationOptions(), [orpc.adminSettings.key(), orpc.me.key()], "Venue saved");
export const useIntegrations = () => useQuery(orpc.adminSettings.integrations.queryOptions());
export const useUpdateIntegration = () => useAction(orpc.adminSettings.updateIntegration.mutationOptions(), [orpc.adminSettings.key()], "Integration updated");
