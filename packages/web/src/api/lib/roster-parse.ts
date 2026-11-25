/**
 * Parsing helpers for roster import (Excel / CSV). Pure functions — no DB.
 */

export const STATIONS = ["Floor", "Bar", "Host", "Wok", "Dim Sum", "Prep", "Dish", "Manager", "Tea Bar"];
export const EXAMPLE_MARK = "EXAMPLE";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

function validYmd(y: number, m: number, d: number): string | null {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Excel serial day number → YYYY-MM-DD. */
function fromSerial(n: number): string | null {
  const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
  return validYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Accepts Date, Excel serial, ISO, d/m/y (Australian), "1 Dec 2026", "Mon 1 December 2026", "Dec 1 2026". */
export function parseDate(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) {
    if (isNaN(v.getTime())) return null;
    // ExcelJS gives dates as UTC midnight; nudge a minute to survive float error.
    const dt = new Date(v.getTime() + 60000);
    return validYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  if (typeof v === "number") return v > 30000 && v < 80000 ? fromSerial(v) : null;
  const s = String(v).trim().toLowerCase().replace(/,/g, " ").replace(/\s+/g, " ");
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[t ].*)?$/);
  if (m) return validYmd(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) return validYmd(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  const words = s.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s+/, "");
  m = words.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,})\.?\s+(\d{4})$/);
  if (m) {
    const mi = MONTHS.indexOf(m[2].slice(0, 3));
    return mi < 0 ? null : validYmd(+m[3], mi + 1, +m[1]);
  }
  m = words.match(/^([a-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\s+(\d{4})$/);
  if (m) {
    const mi = MONTHS.indexOf(m[1].slice(0, 3));
    return mi < 0 ? null : validYmd(+m[3], mi + 1, +m[2]);
  }
  if (/^\d{5}(\.\d+)?$/.test(s)) return fromSerial(Number(s));
  return null;
}

function hm(h: number, min: number): string | null {
  if (h === 24 && min === 0) h = 0;
  if (!Number.isInteger(h) || !Number.isInteger(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** Accepts Excel time (Date on 1899-12-30 or day fraction), "11:00", "11am", "5:30pm", "1100", "17.30", "noon". */
export function parseTime(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (v instanceof Date) {
    if (isNaN(v.getTime())) return null;
    const mins = Math.round((v.getTime() / 60000) % 1440 + 1440) % 1440;
    return hm(Math.floor(mins / 60), mins % 60);
  }
  if (typeof v === "number") {
    if (v >= 0 && v < 1) {
      const mins = Math.round(v * 1440) % 1440;
      return hm(Math.floor(mins / 60), mins % 60);
    }
    return parseTime(String(v));
  }
  const s = String(v).trim().toLowerCase().replace(/\s+/g, "").replace(/\./g, (_c, i, str) => (/\d/.test(str[i - 1] ?? "") && /\d/.test(str[i + 1] ?? "") ? ":" : ""));
  if (s === "noon" || s === "midday") return "12:00";
  if (s === "midnight") return "00:00";
  let m = s.match(/^(\d{1,2})(?::(\d{1,2}))?(?::\d{2})?(am|pm|a|p)?$/);
  let h: number, min: number, ap: string | undefined;
  if (m) {
    h = +m[1];
    // "17.3" (Excel turned 17.30 into a number) → 17:30
    min = m[2] ? (m[2].length === 1 ? +m[2] * 10 : +m[2]) : 0;
    ap = m[3];
  } else {
    m = s.match(/^(\d{3,4})(am|pm|a|p)?$/);
    if (!m) return null;
    h = Math.floor(+m[1] / 100);
    min = +m[1] % 100;
    ap = m[2];
  }
  if (ap) {
    if (h < 1 || h > 12) return null;
    if (ap.startsWith("p") && h !== 12) h += 12;
    if (ap.startsWith("a") && h === 12) h = 0;
  }
  return hm(h, min);
}

/** Break in minutes. Blank → 30. Accepts 30, "30", "30m", "30 mins", "0:30", "1h". */
export function parseBreak(v: unknown): number | null {
  if (v == null || v === "") return 30;
  if (typeof v === "number") return v >= 0 && v <= 240 ? Math.round(v) : null;
  const s = String(v).trim().toLowerCase().replace(/\s+/g, "");
  if (s === "" ) return 30;
  if (s === "none" || s === "no" || s === "-") return 0;
  let m = s.match(/^(\d{1,3})(m|min|mins|minutes)?$/);
  if (m) return +m[1] <= 240 ? +m[1] : null;
  m = s.match(/^(\d):(\d{2})$/);
  if (m) return +m[1] * 60 + +m[2];
  m = s.match(/^(\d(?:\.\d+)?)(h|hr|hrs|hour|hours)$/);
  if (m) return Math.round(+m[1] * 60);
  return null;
}

export function matchStation(v: unknown): string | null {
  const s = cellText(v).toLowerCase().replace(/\s+/g, " ");
  if (!s) return null;
  return STATIONS.find((x) => x.toLowerCase() === s || x.toLowerCase().replace(" ", "") === s.replace(" ", "")) ?? null;
}

/** Normalises an ExcelJS cell value (rich text, formula, hyperlink…) to a primitive. */
export function cellValue(v: unknown): unknown {
  if (v == null) return null;
  if (v instanceof Date || typeof v !== "object") return v;
  const o = v as Record<string, unknown>;
  if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((r) => r.text).join("");
  if ("result" in o) return cellValue(o.result);
  if ("text" in o) return cellValue(o.text);
  return null;
}

export function cellText(v: unknown): string {
  const c = cellValue(v);
  if (c == null) return "";
  if (c instanceof Date) return c.toISOString();
  return String(c).trim();
}

/** Minimal RFC 4180 CSV parser (quotes, escaped quotes, CRLF, BOM). Auto-detects ; or tab delimiters. */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, "");
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const delim = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export type ColKey = "date" | "staff" | "start" | "end" | "break" | "station" | "notes" | "duty" | "printed";
const HEADER_MATCH: [ColKey, RegExp][] = [
  ["date", /^(date|day|shift date)$/],
  ["staff", /^(staff|staff name|name|employee|team member|person|staff member)$/],
  ["start", /^(start|start time|from|begin|starts)$/],
  ["end", /^(end|end time|finish|finish time|to|until|ends)$/],
  ["break", /^(break|break \(mins\)|break mins|break minutes|unpaid break|break \(minutes\))$/],
  ["station", /^(station|role|section|position)$/],
  ["notes", /^(notes|note|comments|comment)$/],
  ["duty", /^duty$/],
  ["printed", /^printed hours$/],
];
const DEFAULT_COLS: ColKey[] = ["date", "staff", "start", "end", "break", "station", "notes", "duty"];

/** Finds the header row within the first 5 rows; falls back to the template's column order. */
export function mapColumns(rows: unknown[][]): { headerIndex: number; cols: Partial<Record<ColKey, number>> } {
  for (let r = 0; r < Math.min(5, rows.length); r++) {
    const cols: Partial<Record<ColKey, number>> = {};
    rows[r].forEach((v, i) => {
      const t = cellText(v).toLowerCase().replace(/\s+/g, " ");
      const hit = HEADER_MATCH.find(([, re]) => re.test(t));
      if (hit && cols[hit[0]] == null) cols[hit[0]] = i;
    });
    if (cols.date != null && cols.staff != null && cols.start != null && cols.end != null) return { headerIndex: r, cols };
  }
  return { headerIndex: -1, cols: Object.fromEntries(DEFAULT_COLS.map((k, i) => [k, i])) };
}

export type StaffRef = { id: string; name: string; department: string | null };

export const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s'-]/g, "").replace(/\s+/g, " ").trim();

export type StaffMatch = { staff?: StaffRef; error?: string; unmatched?: "ambiguous" | "unknown"; candidates?: StaffRef[] };

/**
 * Finds the team member a printed name refers to: a saved alias for this venue first,
 * then the full name, then a first name only one person has.
 */
export function staffMatcher(staff: StaffRef[], aliases: Map<string, string> = new Map()) {
  const byId = new Map(staff.map((s) => [s.id, s]));
  const full = new Map<string, StaffRef[]>();
  const first = new Map<string, StaffRef[]>();
  for (const s of staff) {
    const n = normName(s.name);
    full.set(n, [...(full.get(n) ?? []), s]);
    const f = n.split(" ")[0];
    first.set(f, [...(first.get(f) ?? []), s]);
  }
  return (raw: string): StaffMatch => {
    const n = normName(raw);
    if (!n) return { error: "Missing staff name" };
    const aliased = byId.get(aliases.get(n) ?? "");
    if (aliased) return { staff: aliased };
    const f = full.get(n);
    if (f?.length === 1) return { staff: f[0] };
    if (f && f.length > 1) return { error: `More than one "${raw}" at this venue`, unmatched: "ambiguous", candidates: f };
    if (!n.includes(" ")) {
      const g = first.get(n);
      if (g?.length === 1) return { staff: g[0] };
      if (g && g.length > 1) return { error: `More than one ${raw} — use their full name`, unmatched: "ambiguous", candidates: g };
    }
    return { error: `"${raw}" isn't on this venue's team`, unmatched: "unknown", candidates: [] };
  };
}
