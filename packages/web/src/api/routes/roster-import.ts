import { z } from "zod";
import { and, eq, gte, lte, inArray } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import { member } from "../middleware/auth";
import { db } from "../database";
import { shifts, user, profiles, userVenues, venues, rosterAliases, account } from "../database/schema";
import { can, need, scopeVenues } from "../lib/permissions";
import { addDays, shiftHours, weekStart, today } from "../lib/dates";
import {
  STATIONS,
  EXAMPLE_MARK,
  cellText,
  cellValue,
  mapColumns,
  matchStation,
  parseBreak,
  parseCsv,
  parseDate,
  parseTime,
  staffMatcher,
  normName,
  type StaffRef,
} from "../lib/roster-parse";

import { scanRoster, ScanError, type AiRoster, type ScanFile } from "../lib/roster-ai";
import { DUTIES, dutyLabel, type Duty } from "../../shared/roster-duty";
import { INTERNAL_EMAIL_DOMAIN, isValidLoginName, normalizeLoginName, tidyName } from "../../shared/identity";
import { MIN_PASSWORD } from "../../shared/passwords";
import { auth } from "../auth";

const MAX_ROWS = 1500;
const MAX_BYTES = 10 * 1024 * 1024;

async function venueStaff(venueId: number): Promise<(StaffRef & { position: string | null })[]> {
  const rows = await db
    .select({ id: user.id, name: user.name, position: profiles.position, department: profiles.department, active: profiles.active })
    .from(userVenues)
    .innerJoin(user, eq(user.id, userVenues.userId))
    .innerJoin(profiles, eq(profiles.userId, user.id))
    .where(eq(userVenues.venueId, venueId));
  return rows.filter((r) => r.active).sort((a, b) => a.name.localeCompare(b.name));
}

function access(me: Parameters<typeof need>[0], venueId: number) {
  need(me, "roster", "edit");
  scopeVenues(me, venueId);
}

/** Existing shift counts for each affected week at a venue. */
async function weekSummary(venueId: number, dates: string[]) {
  const weeks = [...new Set(dates.map(weekStart))].sort();
  if (!weeks.length) return [];
  const rows = await db
    .select({ date: shifts.date, published: shifts.published })
    .from(shifts)
    .where(and(eq(shifts.venueId, venueId), gte(shifts.date, weeks[0]), lte(shifts.date, addDays(weeks[weeks.length - 1], 6))));
  return weeks.map((w) => {
    const inWeek = rows.filter((r) => weekStart(r.date) === w);
    return {
      weekStart: w,
      incoming: dates.filter((d) => weekStart(d) === w).length,
      existing: inWeek.length,
      existingPublished: inWeek.filter((r) => r.published).length,
    };
  });
}

const shiftIn = z.object({
  userId: z.string(),
  date: z.string().regex(/^\d{4}-\d\d-\d\d$/),
  start: z.string().regex(/^\d\d:\d\d$/),
  end: z.string().regex(/^\d\d:\d\d$/),
  breakMins: z.number().int().min(0).max(240),
  station: z.string(),
  notes: z.string().max(500).nullish(),
  duty: z.enum(DUTIES).nullish(),
});

function scanChecks(r: AiRoster) {
  const warnings: string[] = [];
  let read = 0;
  const days = new Map<string, number>();
  const mismatch = (label: string, actual: number, expected: number | null, tolerance = 0.015) => {
    if (expected != null && Math.abs(actual - expected) > tolerance)
      warnings.push(`${label}: ${Number(actual.toFixed(2))} h read, ${expected} h printed`);
  };
  for (const p of r.people) {
    let total = 0;
    for (const s of p.shifts) {
      const h = shiftHours(s.start, s.end, 0);
      total += h;
      days.set(s.date, (days.get(s.date) ?? 0) + h);
      mismatch(`${p.name}, ${s.date} ${s.start}–${s.end}`, h, s.printedHours);
    }
    read += total;
    mismatch(p.name, total, p.printedTotal);
  }
  for (const d of r.dayTotals) mismatch(d.date, days.get(d.date) ?? 0, d.hours);
  mismatch("Overall total", read, r.grandTotal);
  if (r.grandTotal == null) warnings.push("No printed overall total could be read. Compare the preview with the original.");
  if (new Set([...days.keys()].map(weekStart)).size > 1) warnings.push("Shifts span more than one week. Check the dates before importing.");
  if (r.invalidLines) warnings.push(`${r.invalidLines} shift lines could not be read. Check the original for missing shifts.`);
  return { read, printed: r.grandTotal, weekLabel: r.weekLabel, warnings };
}

async function checkRows(grid: unknown[][], venueId: number, ai?: AiRoster) {
  const { headerIndex, cols } = mapColumns(grid);
  const team = await venueStaff(venueId);
  const aliases = ai ? await db.select().from(rosterAliases).where(eq(rosterAliases.venueId, venueId)) : [];
  const match = staffMatcher(team, new Map(aliases.map((a) => [a.alias, a.userId])));
  const unresolved = new Map<string, { key: string; name: string; candidates: StaffRef[] }>();
  const at = (r: unknown[], k: keyof typeof cols) => (cols[k] == null ? null : r[cols[k]!]);

  const rows: {
    row: number;
    raw: { date: string; staff: string; start: string; end: string };
    userId: string | null;
    name: string | null;
    date: string | null;
    start: string | null;
    end: string | null;
    breakMins: number;
    station: string;
    notes: string | null;
    hours: number;
    errors: string[];
    staffError: string | null;
    staffKey: string;
    duty: Duty | null;
    printedHours: number | null;
  }[] = [];
  let skipped = 0;
  const seen = new Map<string, number>();

  for (let i = headerIndex + 1; i < grid.length; i++) {
    const r = grid[i] ?? [];
    if (r.every((v) => cellText(v) === "")) continue;
    const notes = cellText(at(r, "notes")) || null;
    if (notes?.toUpperCase().startsWith(EXAMPLE_MARK)) {
      skipped++;
      continue;
    }
    if (rows.length >= MAX_ROWS) throw new ORPCError("BAD_REQUEST", { message: `Import up to ${MAX_ROWS} shifts at a time` });
    const errors: string[] = [];
    const rawDate = at(r, "date");
    const date = parseDate(rawDate);
    if (!date) errors.push(cellText(rawDate) ? `Can't read date "${cellText(rawDate).slice(0, 20)}"` : "Missing date");
    const staffRaw = cellText(at(r, "staff"));
    const who = match(staffRaw);
    const key = normName(staffRaw);
    if (who.error && key) unresolved.set(key, { key, name: staffRaw, candidates: who.candidates ?? [] });
    if (who.error && (!ai || !key)) errors.push(who.error);
    const rawDuty = cellText(at(r, "duty")).toLowerCase();
    const duty = DUTIES.find((v) => v === rawDuty || dutyLabel(v)?.toLowerCase() === rawDuty) ?? null;
    if (rawDuty && !duty) errors.push(`Unknown duty "${rawDuty.slice(0, 40)}"`);
    const rawStart = at(r, "start");
    const rawEnd = at(r, "end");
    const start = parseTime(rawStart);
    const end = parseTime(rawEnd);
    if (!start) errors.push(cellText(rawStart) ? `Can't read start time "${cellText(rawStart).slice(0, 12)}"` : "Missing start time");
    if (!end) errors.push(cellText(rawEnd) ? `Can't read end time "${cellText(rawEnd).slice(0, 12)}"` : "Missing end time");
    if (start && end && start === end) errors.push("Start and end are the same");
    const breakMins = parseBreak(at(r, "break"));
    if (breakMins == null) errors.push("Break should be minutes, e.g. 30");
    const rawStation = cellText(at(r, "station"));
    const station = rawStation ? matchStation(rawStation) : who.staff?.department === "Kitchen" ? "Wok" : "Floor";
    if (!station) errors.push(`Unknown station "${rawStation.slice(0, 20)}"`);
    const hours = start && end ? shiftHours(start, end, breakMins ?? 30) : 0;
    if (start && end && breakMins != null && hours <= 0) errors.push("Break is longer than the shift");
    if (date && (who.staff || key) && start) {
      const k = `${who.staff?.id ?? key}|${date}|${start}`;
      if (seen.has(k)) errors.push(`Same shift as row ${seen.get(k)}`);
      else seen.set(k, i + 1);
    }
    rows.push({
      row: i + 1,
      staffKey: key,
      staffError: who.error ?? null,
      duty,
      printedHours: ai ? (at(r, "printed") as number | null) : null,
      raw: { date: cellText(rawDate).slice(0, 24), staff: cellText(at(r, "staff")).slice(0, 40), start: cellText(rawStart).slice(0, 12), end: cellText(rawEnd).slice(0, 12) },
      userId: who.staff?.id ?? null,
      name: who.staff?.name ?? null,
      date,
      start,
      end,
      breakMins: breakMins ?? 30,
      station: station ?? rawStation,
      notes: notes?.slice(0, 500) ?? null,
      hours,
      errors,
    });
  }

  const good = rows.filter((r) => !r.errors.length && r.userId);
  const possible = ai ? rows.filter((r) => r.date) : good;
  return {
    source: ai ? "ai" as const : "template" as const,
    team: ai ? team : [],
    unmatched: ai ? [...unresolved.values()] : [],
    checks: ai ? scanChecks(ai) : null,
    headerFound: headerIndex >= 0,
    rows,
    skipped,
    valid: good.length,
    invalid: rows.length - good.length,
    weeks: await weekSummary(venueId, possible.map((r) => r.date!)),
  };
}

type Preview = Awaited<ReturnType<typeof checkRows>>;
type ScanState = { status: "reading" } | { status: "ready"; data: Preview } | { status: "failed"; message: string };
const jobs = new Map<string, { owner: string; venueId: number; expires: number; state: ScanState }>();

function startScan(owner: string, venueId: number, file: ScanFile) {
  const now = Date.now();
  for (const [id, job] of jobs) if (job.expires < now) jobs.delete(id);
  if ([...jobs.values()].some((job) => job.owner === owner && job.state.status === "reading")) {
    throw new ORPCError("BAD_REQUEST", { message: "You already have a scan running. Wait for it to finish before starting another." });
  }
  if ([...jobs.values()].filter((job) => job.state.status === "reading").length >= 4 || jobs.size >= 80) {
    throw new ORPCError("BAD_REQUEST", { message: "Roster scanning is busy. Try again shortly." });
  }
  const jobId = crypto.randomUUID();
  const job: (typeof jobs extends Map<string, infer J> ? J : never) = { owner, venueId, expires: now + 15 * 60_000, state: { status: "reading" } };
  jobs.set(jobId, job);
  const expiry = setTimeout(() => jobs.delete(jobId), 15 * 60_000);
  expiry.unref?.();
  void (async () => {
    try {
      const { roster } = await scanRoster(file, today());
      const grid: unknown[][] = [["Date", "Staff name", "Start", "End", "Break (mins)", "Station", "Notes", "Duty", "Printed hours"]];
      const colours = { yellow: "runner", blue: "function", orange: "training", none: null } as const;
      for (const p of roster.people) for (const s of p.shifts) {
        grid.push([s.date, p.name, s.start, s.end, 0, null, null, colours[s.highlight], s.printedHours]);
      }
      job.state = { status: "ready", data: await checkRows(grid, venueId, roster) };
    } catch (e) {
      if (!(e instanceof ScanError || e instanceof ORPCError)) console.error("[roster-scan] Could not prepare preview", e);
      job.state = { status: "failed", message: e instanceof ScanError || e instanceof ORPCError ? e.message : "Couldn't prepare the roster preview. Try the PDF again or use the Excel template." };
    }
  })();
  return { mode: "scanning" as const, jobId };
}

export const rosterImport = {
  importTemplate: member.input(z.object({ venueId: z.number().int().positive() })).handler(async ({ context, input }) => {
    access(context.me, input.venueId);
    const [venue] = await db.select({ name: venues.name }).from(venues).where(eq(venues.id, input.venueId));
    const team = await venueStaff(input.venueId);

    const wb = new ExcelJS.Workbook();
    wb.creator = "Oriental Teahouse Group";
    const ws = wb.addWorksheet("Shifts", { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = [
      { header: "Date", key: "date", width: 14, style: { numFmt: "dd/mm/yyyy" } },
      { header: "Staff name", key: "staff", width: 26 },
      { header: "Start", key: "start", width: 9, style: { numFmt: "hh:mm" } },
      { header: "End", key: "end", width: 9, style: { numFmt: "hh:mm" } },
      { header: "Break (mins)", key: "break", width: 13 },
      { header: "Station", key: "station", width: 13 },
      { header: "Notes", key: "notes", width: 40 },
      { header: "Duty", key: "duty", width: 20 },
    ];
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB0372B" } };
    head.height = 20;

    const nextMon = addDays(weekStart(today()), 7);
    const [y, m, d] = nextMon.split("-").map(Number);
    const ex = ws.addRow({
      date: new Date(Date.UTC(y, m - 1, d)),
      staff: team[0]?.name ?? "Full name",
      start: 11 / 24,
      end: 17 / 24,
      break: 30,
      station: "Floor",
      notes: `${EXAMPLE_MARK} — delete this row (it is skipped on import)`,
    });
    ex.font = { italic: true, color: { argb: "FF8A8178" } };

    const lists = wb.addWorksheet("Lists", { state: "hidden" });
    lists.getCell("A1").value = "Staff";
    lists.getCell("B1").value = "Stations";
    team.forEach((s, i) => (lists.getCell(`A${i + 2}`).value = s.name));
    STATIONS.forEach((s, i) => (lists.getCell(`B${i + 2}`).value = s));
    const staffRange = `Lists!$A$2:$A$${Math.max(2, team.length + 1)}`;
    const stationRange = `Lists!$B$2:$B$${STATIONS.length + 1}`;

    for (let r = 2; r <= 400; r++) {
      ws.getCell(`A${r}`).dataValidation = { type: "date", operator: "greaterThan", allowBlank: true, formulae: [new Date(Date.UTC(2020, 0, 1))], showErrorMessage: true, errorTitle: "Date", error: "Enter a date, e.g. 1/12/2026" };
      ws.getCell(`B${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [staffRange], showErrorMessage: true, errorTitle: "Staff", error: "Pick someone from the list" };
      ws.getCell(`F${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [stationRange], showErrorMessage: true, errorTitle: "Station", error: "Pick a station from the list" };
    }

    const how = wb.addWorksheet("How to");
    how.getColumn(1).width = 100;
    [
      `Roster import — ${venue?.name ?? "venue"}`,
      "",
      "1. Fill in one row per shift on the Shifts sheet. Delete the grey example row.",
      "2. Date: any normal date, e.g. 1/12/2026 (day/month/year), 2026-12-01 or 1 Dec 2026.",
      "3. Staff name: pick from the dropdown. It lists this venue's active team when the template was downloaded.",
      "4. Start / End: 24-hour or am/pm, e.g. 11:00, 17:30, 5:30pm. Shifts that finish after midnight are fine.",
      "5. Break (mins): unpaid break in minutes. Leave blank for 30.",
      "6. Station: pick from the dropdown. Notes are optional.",
      "7. Save the file and upload it on the Roster page (Import). You can also upload a CSV with the same columns.",
      "",
      "If a week already has shifts you'll be asked whether to Replace that week or Add to it.",
      "Imported shifts arrive as drafts — staff only see them after you press Publish.",
    ].forEach((line, i) => {
      const c = how.getCell(`A${i + 1}`);
      c.value = line;
      if (i === 0) c.font = { bold: true, size: 14 };
    });

    const buf = await wb.xlsx.writeBuffer();
    const slug = (venue?.name ?? "venue").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return { filename: `roster-template-${slug}.xlsx`, base64: Buffer.from(buf as ArrayBuffer).toString("base64") };
  }),

  importParse: member
    .input(z.object({ venueId: z.number().int().positive(), filename: z.string().min(1).max(255), base64: z.string().min(1).max(Math.ceil(MAX_BYTES / 3) * 4) }))
    .handler(async ({ context, input }) => {
      access(context.me, input.venueId);
      const bytes = Buffer.from(input.base64, "base64");
      if (!bytes.length || bytes.length > MAX_BYTES) throw new ORPCError("BAD_REQUEST", { message: "Upload a non-empty file up to 10 MB." });
      const name = input.filename.toLowerCase();

      const mediaTypes: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
      const ext = name.split(".").pop() ?? "";
      const mediaType = Object.prototype.hasOwnProperty.call(mediaTypes, ext) ? mediaTypes[ext] : undefined;
      if (mediaType) {
        if (ext === "pdf") {
          if (!bytes.subarray(0, 1024).includes(Buffer.from("%PDF-"))) {
            throw new ORPCError("BAD_REQUEST", { message: "That file doesn't look like a PDF." });
          }
          let pages: number;
          try {
            pages = (await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true })).getPageCount();
          } catch {
            throw new ORPCError("BAD_REQUEST", { message: "Couldn't open that PDF. Export it again without a password and try again." });
          }
          if (pages < 1 || pages > 3) throw new ORPCError("BAD_REQUEST", { message: "Upload 1–3 PDF pages at a time. Export the roster week on its own and try again." });
        }
        return startScan(context.me.id, input.venueId, { filename: input.filename, mediaType, bytes });
      }
      let grid: unknown[][];
      if (name.endsWith(".csv") || name.endsWith(".txt")) {
        grid = parseCsv(bytes.toString("utf8"));
      } else if (name.endsWith(".xlsx") || name.endsWith(".xlsm")) {
        const wb = new ExcelJS.Workbook();
        try {
          await wb.xlsx.load(bytes as unknown as ArrayBuffer);
        } catch {
          throw new ORPCError("BAD_REQUEST", { message: "Couldn't read that Excel file. Save it as .xlsx or CSV and try again." });
        }
        const ws = wb.getWorksheet("Shifts") ?? wb.worksheets.find((w) => w.state === "visible") ?? wb.worksheets[0];
        if (!ws) throw new ORPCError("BAD_REQUEST", { message: "The file has no sheets" });
        grid = [];
        ws.eachRow({ includeEmpty: true }, (row, n) => {
          const vals = Array.isArray(row.values) ? row.values.slice(1) : [];
          grid[n - 1] = vals.map(cellValue);
        });
        for (let i = 0; i < grid.length; i++) grid[i] ??= [];
      } else {
        throw new ORPCError("BAD_REQUEST", { message: "Upload a PDF, Excel, CSV, or a JPG, PNG or WebP image" });
      }

      if ((name.endsWith(".xlsx") || name.endsWith(".xlsm")) && mapColumns(grid).headerIndex < 0) {
        return startScan(context.me.id, input.venueId, { filename: input.filename, mediaType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", bytes });
      }
      return { mode: "ready" as const, data: await checkRows(grid, input.venueId) };
    }),

  importScanStatus: member.input(z.object({ jobId: z.uuid() })).handler(({ context, input }) => {
    const job = jobs.get(input.jobId);
    if (!job || job.owner !== context.me.id || job.expires < Date.now()) {
      throw new ORPCError("NOT_FOUND", { message: "This scan has expired. Upload the file again." });
    }
    access(context.me, job.venueId);
    return job.state;
  }),

  importApply: member
    .input(z.object({
      venueId: z.number().int().positive(), mode: z.enum(["replace", "add"]), shifts: z.array(shiftIn).min(1).max(MAX_ROWS),
      newStaff: z.array(z.object({ key: z.string().min(1).max(200), fullName: z.string().trim().min(3).max(80), department: z.enum(["FOH", "Kitchen", "Bar", "Tea", "Management"]) })).max(30).default([]),
      startingPassword: z.string().min(MIN_PASSWORD).max(128).optional(),
      aliases: z.array(z.object({ alias: z.string().min(1).max(200), userId: z.string() })).max(100).default([]),
    }))
    .handler(async ({ context, input }) => {
      access(context.me, input.venueId);
      const active = new Set((await venueStaff(input.venueId)).map((s) => s.id));
      const newIds = new Map<string, string>();
      const newUsers: { name: string; login: string; id: string; department: string }[] = [];
      const logins = new Set<string>();
      if (input.newStaff.length) {
        if (!can(context.me, "staff", "edit")) throw new ORPCError("FORBIDDEN", { message: "Staff edit permission is needed to create accounts." });
        if (!input.startingPassword) throw new ORPCError("BAD_REQUEST", { message: "Set a starting password for the new staff." });
      }
      const used = new Set(input.shifts.map((s) => s.userId));
      for (const p of input.newStaff) {
        if (!used.has(p.key) || active.has(p.key) || newIds.has(p.key)) throw new ORPCError("BAD_REQUEST", { message: "Invalid new staff selection." });
        const name = tidyName(p.fullName);
        const login = normalizeLoginName(name);
        if (!isValidLoginName(login) || !login.includes(" ")) throw new ORPCError("BAD_REQUEST", { message: `Enter a full name for ${name}.` });
        if (logins.has(login)) throw new ORPCError("CONFLICT", { message: `More than one new account is named ${name}.` });
        logins.add(login);
        const id = crypto.randomUUID();
        newIds.set(p.key, id);
        newUsers.push({ name, login, id, department: p.department });
      }
      if (logins.size) {
        const [taken] = await db.select({ name: user.name }).from(user).where(inArray(user.username, [...logins]));
        if (taken) throw new ORPCError("CONFLICT", { message: `${taken.name} already has an account. Match them to an existing venue staff member instead.` });
      }
      const resolve = (id: string) => newIds.get(id) ?? (active.has(id) ? id : null);
      const values = input.shifts.map((s) => {
        const userId = resolve(s.userId);
        if (!userId) throw new ORPCError("BAD_REQUEST", { message: "Someone in the import isn't on this venue's team any more. Re-upload the file." });
        if (!STATIONS.includes(s.station)) throw new ORPCError("BAD_REQUEST", { message: `Unknown station ${s.station}` });
        if (parseDate(s.date) !== s.date || parseTime(s.start) !== s.start || parseTime(s.end) !== s.end || shiftHours(s.start, s.end, s.breakMins) <= 0) throw new ORPCError("BAD_REQUEST", { message: "Invalid shift date, time or break in import." });
        return { ...s, userId, notes: s.notes || null, venueId: input.venueId, published: false };
      });
      const weeks = [...new Set(values.map((s) => weekStart(s.date)))].sort();
      const ops: Parameters<typeof db.batch>[0][number][] = [];
      const seen = new Set<string>();
      for (const s of values) {
        const key = `${s.userId}|${s.date}|${s.start}`;
        if (seen.has(key)) throw new ORPCError("BAD_REQUEST", { message: `Two incoming shifts have the same staff member, date and start time (${s.date}, ${s.start}). Remove the duplicate and try again.` });
        seen.add(key);
      }
      for (const p of newUsers) {
        const password = await (await auth.$context).password.hash(input.startingPassword!);
        ops.push(db.insert(user).values({ id: p.id, name: p.name, email: `${p.id}@${INTERNAL_EMAIL_DOMAIN}`, emailVerified: true, username: p.login, displayUsername: p.name }));
        ops.push(db.insert(account).values({ id: crypto.randomUUID(), accountId: p.id, providerId: "credential", userId: p.id, password }));
        ops.push(db.insert(profiles).values({ userId: p.id, role: "staff", department: p.department, primaryVenueId: input.venueId, mustChangePassword: true }));
        ops.push(db.insert(userVenues).values({ userId: p.id, venueId: input.venueId }));
      }
      let removed = 0;
      if (input.mode === "replace") {
        const existing = await db.select({ id: shifts.id, date: shifts.date }).from(shifts)
          .where(and(eq(shifts.venueId, input.venueId), gte(shifts.date, weeks[0]), lte(shifts.date, addDays(weeks[weeks.length - 1], 6))));
        const ids = existing.filter((e) => weeks.includes(weekStart(e.date))).map((e) => e.id);
        removed = ids.length;
        for (let i = 0; i < ids.length; i += 200) ops.push(db.delete(shifts).where(inArray(shifts.id, ids.slice(i, i + 200))));
      }
      for (let i = 0; i < values.length; i += 75) ops.push(db.insert(shifts).values(values.slice(i, i + 75)));
      for (const a of input.aliases) {
        const userId = resolve(a.userId);
        const alias = normName(a.alias);
        if (!userId || !alias || !used.has(a.userId)) throw new ORPCError("BAD_REQUEST", { message: "Invalid roster name match." });
        ops.push(db.insert(rosterAliases).values({ venueId: input.venueId, alias, userId, createdBy: context.me.id }).onConflictDoUpdate({
          target: [rosterAliases.venueId, rosterAliases.alias], set: { userId, createdBy: context.me.id },
        }));
      }
      // libsql batch runs as a single transaction: all or nothing.
      await db.batch(ops as [(typeof ops)[number], ...(typeof ops)[number][]]);
      return { added: values.length, removed, weeks, staffCreated: newUsers.length };
    }),
};
