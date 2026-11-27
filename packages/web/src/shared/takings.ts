export const TAKINGS_MAX_DAYS = 366;
export const TAKINGS_MAX_BYTES = 8 * 1024 * 1024;
export type TakingsSource = "csv" | "pdf" | "screenshot";
export type TakingsRow = { date: string; revenue: string; covers: string; printedDate?: string; check?: string };
export type TakingsPreview = {
  rows: TakingsRow[];
  venues: string[];
  printedRevenue: string;
  printedCovers: string;
};

export const validTakingsDate = (date: string) => /^[2]\d{3}-\d\d-\d\d$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;

export function revenueCents(value: string) {
  let text = value.trim();
  if (/^\(.*\)$/.test(text)) text = `-${text.slice(1, -1).trim()}`;
  text = text.replace(/^(?:AUD\s*)?([+-]?)\s*\$?\s*/i, "$1");
  if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) return null;
  const [whole, fraction = ""] = text.replace(/^[+-]/, "").replace(/,/g, "").split(".");
  // Daily POS takings have cent precision. Extra trailing zeroes are harmless.
  if (/[^0]/.test(fraction.slice(2))) return null;
  const cents = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  return Number.isSafeInteger(cents) && cents <= 1_000_000_000 ? cents * (text.startsWith("-") ? -1 : 1) : null;
}

export function coverCount(value: string) {
  const text = value.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(text)) return null;
  const count = Number(text.replace(/,/g, ""));
  return Number.isSafeInteger(count) && count <= 1_000_000 ? count : null;
}
