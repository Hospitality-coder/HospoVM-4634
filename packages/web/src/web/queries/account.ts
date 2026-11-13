import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";

export const useAccount = () => useQuery(orpc.account.get.queryOptions());
export const useSetPhone = () => useAction(orpc.account.setPhone.mutationOptions(), [orpc.account.key()], "Phone number saved");
export const useRemoveDevice = () => useAction(orpc.account.removeDevice.mutationOptions(), [orpc.account.key(), orpc.push.key()], "Device disconnected");
export const useRemoveAppDevice = () => useAction(orpc.account.removeAppDevice.mutationOptions(), [orpc.account.key()], "Phone disconnected");
