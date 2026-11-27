import { addDays, dayLabel, shortDate, weekStart } from "./format";

export type SalesPeriod = "daily" | "weekly" | "monthly" | "yearly";
export function salesBounds(anchor: string, period: SalesPeriod) {
  if (period === "daily") return { from: anchor, to: anchor, label: shortDate(anchor) };
  if (period === "weekly") {
    const from = weekStart(anchor), to = addDays(from, 6);
    return { from, to, label: `${shortDate(from)} – ${shortDate(to)}` };
  }
  if (period === "yearly") {
    const year = anchor.slice(0, 4);
    return { from: `${year}-01-01`, to: `${year}-12-31`, label: year };
  }
  const from = `${anchor.slice(0, 7)}-01`;
  const end = new Date(`${from}T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { from, to: end.toISOString().slice(0, 10), label: dayLabel(from, { month: "long", year: "numeric" }) };
}
