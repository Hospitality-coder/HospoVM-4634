export const JOURNEY_POSITIONS = ["staff", "manager", "chef"] as const;
export type JourneyPosition = (typeof JOURNEY_POSITIONS)[number];
export const JOURNEY_POSITION_LABEL: Record<JourneyPosition, string> = { staff: "Staff", manager: "Manager", chef: "Chef" };

/** Match a path to the person's primary venue and job category. Shared tags are fallbacks. */
export function journeyPosition(role: string, title: string): JourneyPosition {
  return /\bchef\b/i.test(title) ? "chef" : role === "manager" || /\bmanager\b/i.test(title) ? "manager" : "staff";
}
export function matchingJourneyStages<T extends { id: number; venueId: number | null; position: JourneyPosition | null; stageOrder: number }>(journeys: T[], venueId: number | null, position: JourneyPosition) {
  const weight = (j: T) => (j.venueId == null ? 0 : 2) + (j.position == null ? 0 : 1);
  return journeys.filter((j) => (j.venueId == null || j.venueId === venueId) && (j.position == null || j.position === position))
    .sort((a, b) => a.stageOrder - b.stageOrder || weight(b) - weight(a) || a.id - b.id);
}
