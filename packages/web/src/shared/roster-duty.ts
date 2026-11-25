export const DUTIES = ["runner", "function", "training"] as const;
export type Duty = (typeof DUTIES)[number];
export const DUTY_LABEL: Record<Duty, string> = {
  runner: "Shift runner",
  function: "Running function",
  training: "Training",
};
export function dutyLabel(duty: string | null | undefined) {
  return duty && DUTIES.includes(duty as Duty) ? DUTY_LABEL[duty as Duty] : null;
}
