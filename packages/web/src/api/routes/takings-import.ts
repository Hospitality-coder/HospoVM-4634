import { ORPCError } from "@orpc/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { member } from "../middleware/auth";
import { db } from "../database";
import { dailySales } from "../database/schema";
import { need, scopeVenues, type Me } from "../lib/permissions";
import { today } from "../lib/dates";
import { parseTakingsCsv, scanTakingsReport, TakingsReportError } from "../lib/takings-parse";
import { TAKINGS_MAX_BYTES, TAKINGS_MAX_DAYS, validTakingsDate, type TakingsPreview } from "../../shared/takings";

const venue = z.number().int().positive();
const date = z.string().refine(validTakingsDate);
const dayList = z.array(date).min(1).max(TAKINGS_MAX_DAYS);
const snapshot = z.object({ date, revenue: z.number(), covers: z.number(), source: z.string() });
const reviewedRow = z.object({ date, cents: z.number().int().min(-1_000_000_000).max(1_000_000_000), covers: z.number().int().min(0).max(1_000_000) });
const mayImport = (me: Me, id: number) => { need(me, "sales", "edit"); scopeVenues(me, id); };
const atVenueOn = (venueId: number, dates: string[]) => and(eq(dailySales.venueId, venueId), inArray(dailySales.date, dates));
const existingFields = { date: dailySales.date, revenue: dailySales.revenue, covers: dailySales.covers, source: dailySales.source };

type Scan = { status: "reading" } | { status: "ready"; data: TakingsPreview } | { status: "failed"; message: string };
const jobs = new Map<string, { owner: string; venue: number; state: Scan; expires: number }>();
function queueScan(owner: string, venueId: number, bytes: Buffer, mediaType: string, filename: string) {
  for (const [id, job] of jobs) if (job.expires <= Date.now()) jobs.delete(id);
  const active = [...jobs.values()].filter((j) => j.state.status === "reading");
  if (active.length >= 4 || active.some((j) => j.owner === owner) || jobs.size >= 150) throw new ORPCError("TOO_MANY_REQUESTS", { message: "A scan is already running or the scanner is busy. Try again shortly." });
  const id = crypto.randomUUID();
  const job = { owner, venue: venueId, state: { status: "reading" } as Scan, expires: Date.now() + 15 * 60_000 };
  jobs.set(id, job);
  void scanTakingsReport(bytes, mediaType, filename).then((data) => { job.state = { status: "ready", data }; }).catch((e) => {
    if (!(e instanceof TakingsReportError)) console.error("[takings] AI scan failed", e instanceof Error ? e.name : "unknown");
    job.state = { status: "failed", message: e instanceof TakingsReportError ? e.message : "Couldn’t read the report. Try a clearer screenshot of the dated table or upload a CSV." };
  });
  return id;
}

async function fileType(bytes: Buffer, filename: string) {
  const extension = filename.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
  if (extension === "csv") return "csv";
  if (extension === "pdf") {
    let count = 0;
    try { if (bytes.subarray(0, 1024).includes(Buffer.from("%PDF-"))) count = (await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true })).getPageCount(); } catch { /* invalid PDF */ }
    if (count >= 1 && count <= 5) return "application/pdf";
    throw new ORPCError("BAD_REQUEST", { message: "Upload a readable, unlocked PDF with 1–5 pages." });
  }
  if (extension === "png" && bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "image/png";
  if ((extension === "jpg" || extension === "jpeg") && bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) return "image/jpeg";
  if (extension === "webp" && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  throw new ORPCError("BAD_REQUEST", { message: "Use a CSV, PDF, JPEG, PNG or WebP report." });
}

export const takingsImport = {
  previewImport: member.input(z.object({ venueId: venue, filename: z.string().min(1).max(255), base64: z.string().min(1).max(Math.ceil(TAKINGS_MAX_BYTES / 3) * 4) })).handler(async ({ context, input }) => {
    mayImport(context.me, input.venueId);
    const bytes = Buffer.from(input.base64, "base64");
    if (!bytes.length || bytes.length > TAKINGS_MAX_BYTES) throw new ORPCError("BAD_REQUEST", { message: "Choose a non-empty report up to 8 MB." });
    const type = await fileType(bytes, input.filename);
    if (type === "csv") {
      try { return { mode: "ready" as const, data: parseTakingsCsv(bytes.toString("utf8")) }; }
      catch (e) { if (e instanceof TakingsReportError) throw new ORPCError("BAD_REQUEST", { message: e.message }); throw e; }
    }
    return { mode: "scanning" as const, jobId: queueScan(context.me.id, input.venueId, bytes, type, input.filename) };
  }),
  importStatus: member.input(z.object({ jobId: z.uuid() })).handler(({ context, input }) => {
    const job = jobs.get(input.jobId);
    if (!job || job.expires <= Date.now() || job.owner !== context.me.id) throw new ORPCError("NOT_FOUND", { message: "This scan expired. Upload the report again." });
    mayImport(context.me, job.venue);
    return job.state;
  }),
  importExisting: member.input(z.object({ venueId: venue, dates: dayList })).handler(({ context, input }) => {
    mayImport(context.me, input.venueId);
    return db.select(existingFields).from(dailySales).where(atVenueOn(input.venueId, input.dates)).orderBy(dailySales.date);
  }),
  saveImport: member.input(z.object({ venueId: venue, source: z.enum(["csv", "pdf", "screenshot"]), rows: z.array(reviewedRow).min(1).max(TAKINGS_MAX_DAYS), replace: z.array(snapshot).max(TAKINGS_MAX_DAYS) })).handler(async ({ context, input }) => {
    mayImport(context.me, input.venueId);
    const dates = [...new Set(input.rows.map((r) => r.date))].sort();
    if (dates.length !== input.rows.length || dates.some((d) => d > today())) throw new ORPCError("BAD_REQUEST", { message: "Import one row per date, with no future dates." });
    const replace = new Map(input.replace.map((row) => [row.date, row]));
    const stale = () => new ORPCError("CONFLICT", { message: "Takings for these dates changed. Check the current entries and confirm replacement again." });
    try {
      await db.transaction(async (tx) => {
        const current = await tx.select(existingFields).from(dailySales).where(atVenueOn(input.venueId, dates));
        if (current.length !== replace.size || current.some((row) => {
          const prior = replace.get(row.date);
          return !prior || prior.revenue !== row.revenue || prior.covers !== row.covers || prior.source !== row.source;
        })) throw stale();
        for (let i = 0; i < input.rows.length; i += 80) {
          await tx.insert(dailySales).values(input.rows.slice(i, i + 80).map((r) => ({ venueId: input.venueId, date: r.date, revenue: r.cents / 100, covers: r.covers, source: input.source })))
            .onConflictDoUpdate({ target: [dailySales.venueId, dailySales.date], set: { revenue: sql`excluded.revenue`, covers: sql`excluded.covers`, source: sql`excluded.source` } });
        }
      });
    } catch (e) {
      if (/SQLITE_BUSY|SQLITE_CONSTRAINT_(?:PRIMARYKEY|UNIQUE)/i.test(String(e) + String((e as { cause?: unknown })?.cause))) throw stale();
      throw e;
    }
    return { dates, savedRows: dates.length };
  }),
};
