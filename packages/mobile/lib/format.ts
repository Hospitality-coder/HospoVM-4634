/** Dates and times the way the website shows them (Melbourne venues, en-AU). */

export type DateLike = Date | string | number | null | undefined;
export const toDate = (v: DateLike) => (v == null ? new Date() : new Date(v));

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LONG_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "09:30" → "9:30am" */
export function time12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const ap = h >= 12 ? "pm" : "am";
  const hr = h % 12 || 12;
  return `${hr}${m ? `:${String(m).padStart(2, "0")}` : ""}${ap}`;
}

export function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseYmd(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** "Today", "Tomorrow", or "Thursday" within a week, otherwise "Thu 12 Jun". */
export function dayLabel(date: string) {
  const d = parseYmd(date);
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - t.getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff > 1 && diff < 7) return LONG_DAYS[d.getDay()];
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "Thu 12 Jun" */
export function shortDate(date: string) {
  const d = parseYmd(date);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Chat-list style: "4:12pm" today, "Yesterday", "Mon", or "12 Jun". */
export function when(v: DateLike) {
  const d = toDate(v);
  const now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  if (days <= 0) return time12(`${d.getHours()}:${d.getMinutes()}`);
  if (days === 1) return "Yesterday";
  if (days < 7) return DAYS[d.getDay()];
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Time of day for a chat bubble. */
export function clock(v: DateLike) {
  const d = toDate(v);
  return time12(`${d.getHours()}:${d.getMinutes()}`);
}

/** "12 Jun" or "12 Jun 2025" when not this year. */
export function dateOf(v: DateLike) {
  const d = toDate(v);
  const y = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${y}`;
}

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function hours(n: number) {
  return `${Number.isInteger(n) ? n : n.toFixed(1)}h`;
}
