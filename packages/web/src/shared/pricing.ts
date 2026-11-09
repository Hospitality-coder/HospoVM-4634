/**
 * Group pricing — the single place to change what the workspace costs.
 * basePrice 0 = the whole group is free and there is no paywall.
 * extraAdminPrice is charged per admin beyond `includedAdmins` (set it when ready).
 */
export const PRICING = {
  currency: "AUD",
  interval: "month",
  basePrice: 0,
  includedAdmins: 1,
  extraAdminPrice: 0,
} as const;

export const isFreePlan = () => PRICING.basePrice === 0;
