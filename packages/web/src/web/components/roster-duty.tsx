import { dutyLabel } from "../../shared/roster-duty";
import { Pill } from "@/components/ui/kit";

export function RosterDuty({ duty }: { duty?: string | null }) {
  const label = dutyLabel(duty);
  return label ? <Pill tone={duty === "function" ? "navy" : duty === "runner" ? "gold" : "amber"}>{label}</Pill> : null;
}
