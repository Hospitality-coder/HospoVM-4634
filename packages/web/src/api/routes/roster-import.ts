import { z } from "zod";
import { and, eq, gte, lte, inArray } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import ExcelJS from "exceljs";
import { member } from "../middleware/auth";
import { db } from "../database";
import { shifts, user, profiles, userVenues, venues } from "../database/schema";
import { need, scopeVenues } from "../lib/permissions";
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
  type StaffRef,
} from "../lib/roster-parse";

const MAX_ROWS = 1500;
const MAX_BYTES = 5 * 1024 * 1024;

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
});

export const rosterImport = {
  importTemplate: member.input(z.object({ venueId: z.number() })).handler(async ({ context, input }) => {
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
    .input(z.object({ venueId: z.number(), filename: z.string(), base64: z.string() }))
    .handler(async ({ context, input }) => {
      access(context.me, input.venueId);
      const bytes = Buffer.from(input.base64, "base64");
      if (bytes.length > MAX_BYTES) throw new ORPCError("BAD_REQUEST", { message: "File is larger than 5 MB" });
      const name = input.filename.toLowerCase();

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
        throw new ORPCError("BAD_REQUEST", { message: "Upload an .xlsx or .csv file" });
      }

      const { headerIndex, cols } = mapColumns(grid);
      const team = await venueStaff(input.venueId);
      const match = staffMatcher(team);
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
        const who = match(cellText(at(r, "staff")));
        if (who.error) errors.push(who.error);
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
        if (date && who.staff && start) {
          const k = `${who.staff.id}|${date}|${start}`;
          if (seen.has(k)) errors.push(`Same shift as row ${seen.get(k)}`);
          else seen.set(k, i + 1);
        }
        rows.push({
          row: i + 1,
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

      const good = rows.filter((r) => !r.errors.length);
      return {
        headerFound: headerIndex >= 0,
        rows,
        skipped,
        valid: good.length,
        invalid: rows.length - good.length,
        weeks: await weekSummary(input.venueId, good.map((r) => r.date!)),
      };
    }),

  importApply: member
    .input(z.object({ venueId: z.number(), mode: z.enum(["replace", "add"]), shifts: z.array(shiftIn).min(1).max(MAX_ROWS) }))
    .handler(async ({ context, input }) => {
      access(context.me, input.venueId);
      const team = new Set((await venueStaff(input.venueId)).map((s) => s.id));
      for (const s of input.shifts) {
        if (!team.has(s.userId)) throw new ORPCError("BAD_REQUEST", { message: "Someone in the import isn't on this venue's team any more. Re-upload the file." });
        if (!STATIONS.includes(s.station)) throw new ORPCError("BAD_REQUEST", { message: `Unknown station ${s.station}` });
        if (!parseDate(s.date) || !parseTime(s.start) || !parseTime(s.end) || s.start === s.end) throw new ORPCError("BAD_REQUEST", { message: "Invalid shift in import" });
      }
      const weeks = [...new Set(input.shifts.map((s) => weekStart(s.date)))].sort();

      let removed = 0;
      const ops: Parameters<typeof db.batch>[0][number][] = [];
      if (input.mode === "replace") {
        const existing = await db
          .select({ id: shifts.id, date: shifts.date })
          .from(shifts)
          .where(and(eq(shifts.venueId, input.venueId), gte(shifts.date, weeks[0]), lte(shifts.date, addDays(weeks[weeks.length - 1], 6))));
        const ids = existing.filter((e) => weeks.includes(weekStart(e.date))).map((e) => e.id);
        removed = ids.length;
        for (let i = 0; i < ids.length; i += 200) ops.push(db.delete(shifts).where(inArray(shifts.id, ids.slice(i, i + 200))));
      }
      const values = input.shifts.map((s) => ({ ...s, notes: s.notes || null, venueId: input.venueId, published: false }));
      for (let i = 0; i < values.length; i += 100) ops.push(db.insert(shifts).values(values.slice(i, i + 100)));
      // libsql batch runs as a single transaction: all or nothing.
      await db.batch(ops as [(typeof ops)[number], ...(typeof ops)[number][]]);
      return { added: values.length, removed, weeks };
    }),
};
