/** Shared between API and web: leave types and helpers. */
export type LeaveType = "annual" | "sick" | "other";
export type LeaveStatus = "pending" | "approved" | "declined" | "cancelled";

export const LEAVE_TYPES: { value: LeaveType; label: string }[] = [
  { value: "annual", label: "Annual Leave" },
  { value: "sick", label: "Sick Leave" },
  { value: "other", label: "Other (custom)" },
];

export function leaveTypeLabel(type: string, label?: string | null) {
  if (type === "annual") return "Annual Leave";
  if (type === "sick") return "Sick Leave";
  return label?.trim() || "Other Leave";
}

/** Inclusive calendar days between two YYYY-MM-DD dates. */
export function leaveDays(start: string, end: string) {
  const ms = new Date(end + "T00:00:00Z").getTime() - new Date(start + "T00:00:00Z").getTime();
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}
