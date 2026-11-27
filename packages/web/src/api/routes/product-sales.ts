import { ORPCError } from "@orpc/server";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { db } from "../database";
import { productSaleDays as days, productSaleLines as lines, venues } from "../database/schema";
import { member } from "../middleware/auth";
import { addDays, weekStart } from "../lib/dates";
import { can, need, scopeVenues, type Me } from "../lib/permissions";
import { parseProductCsv, ProductReportError, scanProductReport } from "../lib/product-sales-parse";
import { PRODUCT_GROUPS, SALES_DAY_LIMIT, SALES_ROW_LIMIT, SALES_UPLOAD_LIMIT, salesKey, salesText, summaryLine, type ProductGroup, type SalesPreview } from "../../shared/product-sales";

const date = z.iso.date();
const venue = z.number().int().positive();
const dayList = z.array(date).min(1).max(SALES_DAY_LIMIT);
const amount = z.number().int().min(-1_000_000_000).max(1_000_000_000);
const source = z.enum(["csv", "pdf", "photo"]);
const fname = z.string().trim().min(1).max(255);
const row = z.object({ date, name: z.string().trim().min(1).max(240), category: z.string().trim().max(120), group: z.enum(PRODUCT_GROUPS), quantityMilli: amount, totalCents: amount });
const mayView = (me: Me, id: number | null) => { need(me, "sales", "view"); return scopeVenues(me, id); };
const mayImport = (me: Me, id: number) => { need(me, "sales", "edit"); scopeVenues(me, id); };
const getExisting = (venueId: number, dates: string[]) => db.select({ date: days.date, id: days.id }).from(days).where(and(eq(days.venueId, venueId), inArray(days.date, dates)));

const MEDIA: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
type ScanState = { status: "reading" } | { status: "ready"; data: SalesPreview } | { status: "failed"; message: string };
const jobs = new Map<string, { owner: string; venueId: number; expires: number; state: ScanState }>();
const jobTTL = 15 * 60_000;
function queueScan(owner: string, venueId: number, file: Buffer, mediaType: string, filename: string) {
  for (const [id, job] of jobs) if (job.expires < Date.now()) jobs.delete(id);
  const pending = [...jobs.values()].filter((job) => job.state.status === "reading");
  if (pending.length >= 4 || pending.some((j) => j.owner === owner) || jobs.size >= 200) throw new ORPCError("TOO_MANY_REQUESTS", { message: "A scan is already running or the scanner is busy. Try again shortly." });
  const id = crypto.randomUUID();
  const job: (typeof jobs extends Map<string, infer V> ? V : never) = { owner, venueId, expires: Date.now() + jobTTL, state: { status: "reading" } };
  jobs.set(id, job);
  void scanProductReport(file, mediaType, filename).then((data) => { job.state = { status: "ready", data }; }).catch((e) => {
    if (!(e instanceof ProductReportError)) console.error("[product sales] AI scan failed", e instanceof Error ? e.name : "unknown");
    job.state = { status: "failed", message: e instanceof ProductReportError ? e.message : "Couldn’t read the product report. Try a clearer photo of the itemised table, a shorter PDF, or a CSV export." };
  });
  return id;
}

type Ranked = { name: string; category: string; group: ProductGroup; quantityMilli: number; totalCents: number };
export const productSales = {
  list: member.input(z.object({ venueId: venue.nullable(), date, period: z.enum(["day", "week", "month"]) })).handler(async ({ context, input }) => {
    const ids = mayView(context.me, input.venueId);
    const from = input.period === "day" ? input.date : input.period === "week" ? weekStart(input.date) : `${input.date.slice(0, 7)}-01`;
    const nextMonth = new Date(`${from}T00:00:00Z`);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1, 0);
    const to = input.period === "day" ? from : input.period === "week" ? addDays(from, 6) : nextMonth.toISOString().slice(0, 10);
    const inScope = and(inArray(days.venueId, ids.length ? ids : [-1]), gte(days.date, from), lte(days.date, to));
    const [coverage, raw] = await db.batch([
      db.select({ venueId: days.venueId, date: days.date }).from(days).where(inScope).orderBy(days.date, days.venueId),
      db.select({ name: lines.name, category: lines.category, group: lines.group, quantityMilli: lines.quantityMilli, totalCents: lines.totalCents }).from(days).innerJoin(lines, eq(lines.dayId, days.id)).where(inScope).orderBy(days.date, days.venueId, lines.id),
    ]);
    const merged = new Map<string, Ranked>();
    for (const x of raw) {
      const key = JSON.stringify([x.group, salesKey(x.category), salesKey(x.name)]);
      const old = merged.get(key);
      if (old) { old.quantityMilli += x.quantityMilli; old.totalCents += x.totalCents; }
      else merged.set(key, { ...x });
    }
    return { from, to, coverage, rows: [...merged.values()].sort((a, b) => b.quantityMilli - a.quantityMilli || a.name.localeCompare(b.name) || a.category.localeCompare(b.category)), canImport: can(context.me, "sales", "edit") && ids.length > 0 };
  }),

  preview: member.input(z.object({ venueId: venue, filename: fname, base64: z.string().min(1).max(Math.ceil(SALES_UPLOAD_LIMIT / 3) * 4) })).handler(async ({ context, input }) => {
    mayImport(context.me, input.venueId);
    const [validVenue] = await db.select({ id: venues.id }).from(venues).where(eq(venues.id, input.venueId));
    if (!validVenue) throw new ORPCError("NOT_FOUND", { message: "Venue not found." });
    const bytes = Buffer.from(input.base64, "base64");
    if (!bytes.length || bytes.length > SALES_UPLOAD_LIMIT) throw new ORPCError("BAD_REQUEST", { message: "Choose a non-empty file up to 8 MB." });
    const ext = input.filename.toLowerCase().split(".").pop() ?? "";
    if (ext === "csv") {
      try { return { mode: "ready" as const, data: parseProductCsv(bytes.toString("utf8"), input.filename) }; }
      catch (e) { if (e instanceof ProductReportError) throw new ORPCError("BAD_REQUEST", { message: e.message }); throw e; }
    }
    const mediaType = Object.prototype.hasOwnProperty.call(MEDIA, ext) ? MEDIA[ext] : null;
    if (!mediaType) throw new ORPCError("BAD_REQUEST", { message: "Use a CSV, PDF, JPEG, PNG or WebP file." });
    if (ext === "pdf") {
      let count = 0;
      try { if (bytes.subarray(0, 1024).includes(Buffer.from("%PDF-"))) count = (await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true })).getPageCount(); } catch { /* invalid PDF */ }
      if (!count || count > 5) throw new ORPCError("BAD_REQUEST", { message: "Upload a readable, unlocked PDF with 1–5 pages." });
    } else {
      const valid = ext === "png" ? bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
        : ext === "webp" ? bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" : bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
      if (!valid) throw new ORPCError("BAD_REQUEST", { message: "The file doesn’t match its image type." });
    }
    return { mode: "scanning" as const, jobId: queueScan(context.me.id, input.venueId, bytes, mediaType, input.filename) };
  }),

  scanStatus: member.input(z.object({ jobId: z.uuid() })).handler(({ context, input }) => {
    const job = jobs.get(input.jobId);
    if (!job || job.expires < Date.now() || job.owner !== context.me.id) throw new ORPCError("NOT_FOUND", { message: "This scan has expired. Upload the file again." });
    mayImport(context.me, job.venueId);
    return job.state;
  }),

  existing: member.input(z.object({ venueId: venue, dates: dayList })).handler(async ({ context, input }) => {
    mayImport(context.me, input.venueId);
    return getExisting(input.venueId, input.dates);
  }),

  save: member.input(z.object({ venueId: venue, filename: fname, source, rows: z.array(row).min(1).max(SALES_ROW_LIMIT), replaceIds: z.array(z.uuid()).max(SALES_DAY_LIMIT) })).handler(async ({ context, input }) => {
    mayImport(context.me, input.venueId);
    if (input.rows.some((r) => summaryLine(r.name))) throw new ORPCError("BAD_REQUEST", { message: "Subtotal, total and tip rows cannot be saved as products." });
    const dates = [...new Set(input.rows.map((r) => r.date))].sort();
    if (dates.length > SALES_DAY_LIMIT) throw new ORPCError("BAD_REQUEST", { message: "Save up to 31 sale dates at a time." });
    const before = await getExisting(input.venueId, dates);
    const stale = () => new ORPCError("CONFLICT", { message: "An import already exists or changed. Review the current dates and confirm replacement again." });
    const ids = new Set(input.replaceIds);
    if (before.length !== ids.size || before.some((r) => !ids.has(r.id))) throw stale();
    const byDate = new Map(dates.map((d) => [d, crypto.randomUUID()]));
    const ops: Parameters<typeof db.batch>[0][number][] = [];
    // The unique venue/date key rejects a concurrent insert/replacement. Deletions target only the IDs the reviewer saw.
    if (before.length) {
      ops.push(db.delete(lines).where(inArray(lines.dayId, [...ids])));
      ops.push(db.delete(days).where(and(eq(days.venueId, input.venueId), inArray(days.id, [...ids]))));
    }
    ops.push(db.insert(days).values(dates.map((d) => ({ id: byDate.get(d)!, venueId: input.venueId, date: d, filename: input.filename, source: input.source, importedBy: context.me.id }))));
    for (let i = 0; i < input.rows.length; i += 80) ops.push(db.insert(lines).values(input.rows.slice(i, i + 80).map((r) => ({ dayId: byDate.get(r.date)!, name: salesText(r.name), category: salesText(r.category) || "Uncategorised", group: r.group, quantityMilli: r.quantityMilli, totalCents: r.totalCents }))));
    try { await db.batch(ops as [(typeof ops)[number], ...(typeof ops)[number][]]); }
    catch (e) { if (/unique|constraint/i.test(String(e) + String((e as { cause?: unknown })?.cause))) throw stale(); throw e; }
    return { dates, savedRows: input.rows.length };
  }),
};
