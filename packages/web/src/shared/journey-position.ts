export const JOURNEY_POSITIONS = ["staff", "manager", "chef"] as const;
export type JourneyPosition = (typeof JOURNEY_POSITIONS)[number];
export const JOURNEY_POSITION_LABEL: Record<JourneyPosition, string> = { staff: "Staff", manager: "Manager", chef: "Chef" };
