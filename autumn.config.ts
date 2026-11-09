import { feature, plan, item } from "atmn";

export const groupAccess = feature({
  id: "group_access",
  name: "Group management access",
  type: "boolean",
});

export const groupPro = plan({
  id: "group_pro",
  name: "Teahouse Group Pro",
  description: "Full access for all venues, managers and staff",
  price: { amount: 149, interval: "month" },
  items: [item({ featureId: groupAccess.id })],
});

export default {
  features: [groupAccess],
  plans: [groupPro],
};
