import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useAction } from "../lib/mutate";

export const useBillingStatus = () => useQuery(orpc.billing.status.queryOptions());
export const useCheckout = () => useAction(orpc.billing.checkout.mutationOptions(), [], false);
export const usePortal = () => useAction(orpc.billing.portal.mutationOptions(), [], false);
export const useRefreshBilling = () => useAction(orpc.billing.refresh.mutationOptions(), [orpc.me.key(), orpc.billing.key()], false);
export const useRedeemCode = () => useAction(orpc.billing.redeemCode.mutationOptions(), [orpc.me.key(), orpc.billing.key()], "Access unlocked");
