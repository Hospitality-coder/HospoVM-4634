export const PRODUCT_GROUPS = ["food", "drinks", "uncategorised"] as const;
export type ProductGroup = (typeof PRODUCT_GROUPS)[number];
export const PRODUCT_GROUP_LABEL = { food: "Food", drinks: "Drinks", uncategorised: "Uncategorised" } as const;
export const SALES_ROW_LIMIT = 600;
export const SALES_DAY_LIMIT = 31;
export const SALES_UPLOAD_LIMIT = 8 * 1024 * 1024;

export const salesText = (value: string) => value.trim().replace(/\s+/g, " ");
export const salesKey = (value: string) => salesText(value).normalize("NFC").toLowerCase();
export const summaryLine = (name: string) => /^(?:sub[ -]?total|grand total|total(?: (?:sales|items|tips|qty|quantity|\(incl\. gst\)))?|tips)(?::)?$/i.test(salesText(name));
export const placeholderLine = (name: string) => /^(?:[-_–—\s]+|open item|miscellaneous item)$/i.test(salesText(name));

function scaled(v: string, digits: number) {
  const raw = v.trim().replace(/^\((.*)\)$/, "-$1").replace(/\bAUD\s*/i, "").replace(/[\s$,]/g, "");
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(raw)) return null;
  const n = Math.round(Math.abs(Number(raw)) * 10 ** digits + 1e-7) * (raw.startsWith("-") ? -1 : 1);
  return Number.isSafeInteger(n) && Math.abs(n) <= 1_000_000_000 ? n : null;
}
export const quantityMilli = (v: string) => scaled(v, 3);
export const salesCents = (v: string) => scaled(v, 2);

export type SalesReviewRow = { name: string; date: string; quantity: string; total: string; group: ProductGroup; category: string };
export type SalesPreview = {
  rows: SalesReviewRow[];
  suggestedDate: string;
  stores: string[];
  warnings: string[];
  reportedQuantity: number | null;
  reportedCents: number | null;
};
