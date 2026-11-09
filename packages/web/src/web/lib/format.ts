const TZ = "Australia/Melbourne";

export const aud = (n: number | null | undefined, digits = 0) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);

export const num = (n: number, digits = 0) => new Intl.NumberFormat("en-AU", { maximumFractionDigits: digits }).format(n);

export const pct = (n: number, digits = 1) => `${n.toFixed(digits)}%`;

/** YYYY-MM-DD in Melbourne. */
export function todayISO(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function addDays(date: string, n: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekStart(date: string) {
  const d = new Date(date + "T00:00:00Z");
  return addDays(date, -((d.getUTCDay() + 6) % 7));
}

/** "Mon 12 Nov" from YYYY-MM-DD */
export function dayLabel(date: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-AU", { ...opts, timeZone: "UTC" });
}

export function dateTime(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-AU", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function shortDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  const v = typeof d === "string" && d.length === 10 ? new Date(d + "T00:00:00Z") : new Date(d);
  return v.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: typeof d === "string" && d.length === 10 ? "UTC" : TZ });
}

export function timeAgo(d: Date | string | null | undefined) {
  if (!d) return "—";
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function daysUntil(date: string) {
  return Math.round((new Date(date + "T00:00:00Z").getTime() - new Date(todayISO() + "T00:00:00Z").getTime()) / 864e5);
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

export function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
