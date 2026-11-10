import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";

export const usePushStatus = () => useQuery(orpc.push.status.queryOptions());
export const useSavePushSubscription = () => useAction(orpc.push.subscribe.mutationOptions(), [orpc.push.key(), orpc.account.key()], false);
export const useRemovePushSubscription = () => useAction(orpc.push.unsubscribe.mutationOptions(), [orpc.push.key(), orpc.account.key()], "Notifications turned off on this device");
export const useTestPush = () => useAction(orpc.push.test.mutationOptions(), [], false);
