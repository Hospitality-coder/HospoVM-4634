import { useRef, useState, type ChangeEvent } from "react";
import { AlertTriangle, Camera, FileSpreadsheet, FileUp } from "lucide-react";
import { Button, ErrorNote, Field, Input, Loading, Modal, Pill, Select } from "@/components/ui/kit";
import { errMsg } from "@/lib/api";
import { downloadCsv } from "@/lib/csv";
import { aud, num, shortDate, todayISO } from "@/lib/format";
import { prepareReportPhoto, readReportFile } from "@/lib/report-upload";
import type { VenueLite } from "@/lib/venue";
import { useSaveTakingsImport, useTakingsExisting, useTakingsPreview, useTakingsScan } from "@/queries/takings";
import { coverCount, revenueCents, TAKINGS_MAX_BYTES, validTakingsDate, type TakingsPreview, type TakingsRow, type TakingsSource } from "../../shared/takings";

const pageSize = 10;
const checkClass = "flex items-start gap-2 text-[13px] text-ink [&>input]:mt-0.5 [&>input]:size-4 [&>input]:shrink-0 [&>input]:accent-cinnabar";
type Upload = { venue: VenueLite; filename: string; source: TakingsSource };
type Props = { venues: VenueLite[]; initialVenue: number | null; onClose: () => void; onDone: (venueId: number, dates: string[], skipped: number) => void };

export function TakingsImport({ venues, initialVenue, onClose, onDone }: Props) {
  const [venueId, setVenueId] = useState(initialVenue ?? (venues.length === 1 ? venues[0].id : null));
  const [upload, setUpload] = useState<Upload | null>(null);
  const [data, setData] = useState<TakingsPreview | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const csvRef = useRef<HTMLInputElement>(null), fileRef = useRef<HTMLInputElement>(null), cameraRef = useRef<HTMLInputElement>(null);
  const preview = useTakingsPreview(), scan = useTakingsScan(jobId);
  const scanned = scan.data?.status === "ready" ? scan.data.data : null;
  const busy = reading || preview.isPending || (!!jobId && !scan.isError && (!scan.data || scan.data.status === "reading"));
  const scanError = scan.isError ? errMsg(scan.error) : scan.data?.status === "failed" ? scan.data.message : "";
  const ready = data ?? scanned;
  if (upload && ready) return <Review upload={upload} data={ready} onClose={onClose} onDone={onDone} onReset={() => { setUpload(null); setData(null); setJobId(null); setError(""); }} />;

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    const venue = venues.find((v) => v.id === venueId);
    if (!file || !venue || busy) return;
    const source: TakingsSource = /\.csv$/i.test(file.name) ? "csv" : /\.pdf$/i.test(file.name) ? "pdf" : "screenshot";
    setReading(true); setError(""); setJobId(null); setData(null);
    try {
      if (file.size > (source === "screenshot" ? 25 * 1024 * 1024 : TAKINGS_MAX_BYTES)) throw new Error("Choose a report up to 8 MB or a photo up to 25 MB before resizing.");
      const prepared = source === "screenshot" ? await prepareReportPhoto(file, "the Sales By Day table") : file;
      if (!prepared.size || prepared.size > TAKINGS_MAX_BYTES) throw new Error("Choose a readable, non-empty report up to 8 MB.");
      const filename = prepared.name.length > 255 ? `${prepared.name.slice(0, 220)}.${prepared.name.split(".").pop()?.slice(0, 10)}` : prepared.name;
      setUpload({ venue, filename, source });
      const response = await preview.mutateAsync({ venueId: venue.id, filename, base64: await readReportFile(prepared) });
      if (response.mode === "ready") setData(response.data);
      else setJobId(response.jobId);
    } catch (e) { setError(errMsg(e)); }
    finally { setReading(false); }
  }

  return <Modal open eyebrow="Sales & Revenue" title="Import daily takings" onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
    <Field label="Import takings into venue"><Select value={venueId ?? ""} disabled={busy} onChange={(e) => { setVenueId(Number(e.target.value) || null); setError(""); setJobId(null); }}><option value="" disabled>Select a venue</option>{venues.map((v) => <option value={v.id} key={v.id}>{v.name}</option>)}</Select></Field>
    <p className="my-4 text-[13px] text-mute">Use the POS <strong className="text-ink">Sales By Day</strong> table with dates, GST-inclusive <strong>Amount</strong> and <strong>Pax</strong> (covers). Keep the report dates and column headings visible. Charts, weekly totals without daily rows, and product reports can’t be imported here.</p>
    <div className="flex flex-wrap gap-2">
      <Button disabled={!venueId || busy} onClick={() => csvRef.current?.click()} icon={<FileSpreadsheet className="size-4" />}>Upload CSV</Button>
      <Button variant="secondary" disabled={!venueId || busy} onClick={() => fileRef.current?.click()} icon={<FileUp className="size-4" />}>Upload PDF or screenshot</Button>
      <Button variant="secondary" disabled={!venueId || busy} onClick={() => cameraRef.current?.click()} icon={<Camera className="size-4" />}>Take photo</Button>
    </div>
    <input className="hidden" ref={csvRef} type="file" aria-label="Daily takings CSV" accept=".csv,text/csv" onChange={choose} />
    <input className="hidden" ref={fileRef} type="file" aria-label="Daily takings PDF or screenshot" accept=".pdf,application/pdf,image/*" onChange={choose} />
    <input className="hidden" ref={cameraRef} type="file" aria-label="Photograph daily takings" accept="image/*" capture="environment" onChange={choose} />
    <p className="mt-4 text-[12px] text-mute">CSV columns: Date, Revenue incl. GST, Covers. PDFs: 1–5 pages. One venue per report.</p>
    {busy && <Loading label={jobId ? "Reading the daily table with AI…" : "Opening the report…"} />}
    {(error || scanError) && <div className="mt-4" role="alert"><ErrorNote error={new Error(error || scanError)} /></div>}
  </Modal>;
}

function targetsVenue(report: string, venue: VenueLite) {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const store = ` ${normalize(report)} `;
  return [venue.name, venue.shortName].map(normalize).some((name) => name.length >= 4 && store.includes(` ${name} `));
}

type IncludedRow = TakingsRow & { included: boolean };
function Review({ upload, data, onClose, onDone, onReset }: { upload: Upload; data: TakingsPreview; onReset: () => void } & Pick<Props, "onClose" | "onDone">) {
  const today = todayISO();
  const [rows, setRows] = useState<IncludedRow[]>(() => data.rows.map((r) => ({ ...r, included: !validTakingsDate(r.date) || r.date <= today })));
  const [reviewed, setReviewed] = useState(false);
  const [replacement, setReplacement] = useState("");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [focus, setFocus] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const save = useSaveTakingsImport();
  const dateCounts = new Map<string, number>();
  for (const r of rows) if (r.included && validTakingsDate(r.date)) dateCounts.set(r.date, (dateCounts.get(r.date) ?? 0) + 1);
  const lines = rows.map((r, ix) => {
    const cents = revenueCents(r.revenue), covers = coverCount(r.covers);
    const dateIssue = !validTakingsDate(r.date) ? "Enter a valid sale date." : r.date > today ? "Future date: not eligible to import." : r.included && (dateCounts.get(r.date) ?? 0) > 1 ? "Duplicate date: include only one row per day." : "";
    const blocking = !!dateIssue || cents == null || covers == null;
    const issues = [dateIssue, cents == null ? "Enter a GST-inclusive amount to the nearest cent." : "", covers == null ? "Enter Pax as a whole number (not order count)." : "", r.check ?? "", cents === 0 && covers === 0 ? "Zero revenue and zero covers. Include only if this day is final." : ""].filter(Boolean);
    return { r, ix, cents, covers, issues, dateIssue, blocking };
  });
  const included = lines.filter(({ r }) => r.included);
  const excluded = lines.filter(({ r }) => !r.included);
  const flagged = lines.filter(({ issues }) => issues.length > 0);
  const flaggedIncluded = flagged.filter(({ r }) => r.included);
  const blocked = included.filter(({ blocking }) => blocking);
  const dates = [...dateCounts.keys()].filter((d) => d <= today).sort();
  const existing = useTakingsExisting(upload.venue.id, dates);
  const conflicts = existing.data ?? [];
  const signature = JSON.stringify([dates, conflicts]);
  const canSave = !!included.length && !blocked.length && reviewed && !!existing.data && !existing.isFetching && !existing.isError && (!conflicts.length || replacement === signature) && !save.isPending;
  const shown = flaggedOnly ? lines.filter((r) => r.issues.length || r.ix === focus) : lines;
  const pages = Math.ceil(shown.length / pageSize), at = Math.min(page, Math.max(0, pages - 1));
  const mismatch = data.venues.some((v) => !targetsVenue(v, upload.venue));
  const sum = included.reduce((v, r) => v + (r.cents ?? 0), 0), pax = included.reduce((v, r) => v + (r.covers ?? 0), 0);
  const readSum = lines.every((r) => r.cents != null) ? lines.reduce((v, r) => v + r.cents!, 0) : null;
  const readPax = lines.every((r) => r.covers != null) ? lines.reduce((v, r) => v + r.covers!, 0) : null;
  const printSum = revenueCents(data.printedRevenue), printPax = coverCount(data.printedCovers);
  const totalsMismatch = (printSum != null && readSum != null && printSum !== readSum) || (printPax != null && readPax != null && printPax !== readPax);

  function edit(ix: number, changes: Partial<IncludedRow>) {
    setReviewed(false); setReplacement("");
    setRows((all) => all.map((r, i) => i === ix ? { ...r, ...changes } : r));
  }
  function skipFlagged() {
    if (!flaggedIncluded.length || flaggedIncluded.length === included.length) return;
    const skip = new Set(flaggedIncluded.map(({ ix }) => ix));
    setRows((all) => all.map((r, i) => skip.has(i) ? { ...r, included: false } : r));
    setReplacement(""); setFlaggedOnly(true); setPage(0);
  }
  function exportSkipped() {
    const text = (value: string) => /^[\s\uFEFF]*[=+\-@\t\r\n＝＋－＠]/.test(value) ? `'${value}` : value;
    downloadCsv("skipped-daily-takings.csv", excluded.map(({ ix, r, issues }) => ({ line: ix + 1, venue: text(upload.venue.name), date: text(r.date || r.printedDate || ""), "Revenue incl GST": text(r.revenue), covers: text(r.covers), notes: issues.join(" ") || "Excluded during review." })));
  }
  async function submit() {
    if (!canSave) return;
    try {
      const result = await save.mutateAsync({ venueId: upload.venue.id, source: upload.source, rows: included.map(({ r, cents, covers }) => ({ date: r.date, cents: cents!, covers: covers! })), replace: conflicts });
      onDone(upload.venue.id, result.dates, excluded.length);
    } catch { setReplacement(""); void existing.refetch(); }
  }

  return <Modal open wide eyebrow={upload.venue.shortName} title="Review daily takings" onClose={() => { if (!save.isPending) onClose(); }} footer={<>
    <Button variant="secondary" disabled={save.isPending} onClick={onReset}>Change file</Button>
    <Button loading={save.isPending} disabled={!canSave} onClick={submit}>{save.isPending ? "Saving…" : conflicts.length ? "Replace & save" : `Save ${included.length} ${included.length === 1 ? "day" : "days"}`}</Button>
  </>}>
    <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
      <div className="text-[13px] text-mute"><p className="break-all"><strong className="text-ink">{upload.venue.name}</strong> · {upload.filename}</p>{data.venues.length > 0 && <p>Venue on report: {data.venues.join(", ")}</p>}{upload.source !== "csv" && <p className="mt-1">Read by AI. Compare dates, amounts and Pax with the original report before saving.</p>}</div>
      <div className="rounded-[10px] border border-line bg-paper-2/70 p-3 text-[13px]">
        <div className="font-semibold tabular-nums">{included.length} of {rows.length} rows included · {aud(sum / 100, 2)} incl. GST · {num(pax)} covers{blocked.length > 0 ? " (incomplete)" : ""}</div>
        {(data.printedRevenue || data.printedCovers) && <div className="mt-1 text-mute">Printed totals: {printSum == null ? "Revenue not verified" : aud(printSum / 100, 2)} · {printPax == null ? "Pax not verified" : `${num(printPax)} Pax`}</div>}
      </div>
      {(mismatch || totalsMismatch) && <div className="space-y-1 rounded-[10px] bg-amber-soft p-3 text-[13px]">{mismatch && <p><AlertTriangle className="mr-1 inline size-4" />The venue on the report doesn’t match the selected venue. Check before saving, or change the venue.</p>}{totalsMismatch && <p><AlertTriangle className="mr-1 inline size-4" />The read rows don’t add up to the printed totals. Check the source report before saving.</p>}</div>}
      {(flagged.length > 0 || flaggedOnly || excluded.length > 0) && <div className="space-y-2 rounded-[10px] border border-line p-3 text-[13px]">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={flaggedOnly ? "secondary" : "ink"} aria-pressed={!flaggedOnly} onClick={() => { setFlaggedOnly(false); setPage(0); }}>All rows ({rows.length})</Button>
          <Button size="sm" variant={flaggedOnly ? "ink" : "secondary"} aria-pressed={flaggedOnly} onClick={() => { setFlaggedOnly(true); setPage(0); }}>Flagged only ({flagged.length})</Button>
          {flaggedIncluded.length > 0 && <Button size="sm" variant="secondary" disabled={flaggedIncluded.length === included.length} onClick={skipFlagged}>Skip flagged &amp; save</Button>}
        </div>
        {blocked.length > 0 && <p className="text-cinnabar">{blocked.length} included {blocked.length === 1 ? "row needs" : "rows need"} correction or exclusion before saving.</p>}
        {flaggedIncluded.length > 0 && flaggedIncluded.length === included.length && <p className="text-mute">Skipping every included row would leave nothing to save.</p>}
        {excluded.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2"><output>{excluded.length} skipped. These rows won’t count toward totals or be saved.</output><Button size="sm" variant="secondary" onClick={exportSkipped}>Download skipped CSV</Button></div>}
      </div>}
      <div className="space-y-2">
        {!shown.length && <p className="text-[13px] text-mute">No flagged rows.</p>}
        {shown.slice(at * pageSize, (at + 1) * pageSize).map(({ r, ix, issues, dateIssue, cents, covers, blocking }) => {
          const n = ix + 1, hint = issues.length ? `takings-issues-${n}` : undefined;
          return <div key={ix} onFocusCapture={() => setFocus(ix)} onBlurCapture={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(null); }} className={`rounded-[10px] border px-3 py-2.5 ${r.included && blocking ? "border-cinnabar/55" : "border-line"}`}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2 text-[12px] text-mute">Row {n}{r.printedDate ? ` · ${r.printedDate}` : ""}{issues.length > 0 && <Pill tone="amber">{blocking ? "Needs correction" : "Check this row"}</Pill>}</div><label className={checkClass}><input type="checkbox" checked={r.included} aria-label={`Include row ${n}`} onChange={(e) => edit(ix, { included: e.target.checked })} /> Include row {n}</label></div>
            {issues.length > 0 && <ul id={hint} className={`mb-2 list-inside list-disc text-[12px] ${r.included && blocking ? "text-cinnabar" : "text-mute"}`}>{issues.map((msg) => <li key={msg}>{msg}</li>)}</ul>}
            {r.included ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Field label="Sale date" className="col-span-2 min-w-0 sm:col-span-1"><Input type="date" max={today} value={r.date} aria-label={`Sale date ${n}`} aria-invalid={!!dateIssue} aria-describedby={hint} onChange={(e) => edit(ix, { date: e.target.value })} /></Field>
              <Field label="Revenue incl. GST" className="min-w-0"><Input inputMode="decimal" value={r.revenue} aria-label={`Revenue ${n}`} aria-invalid={cents == null} aria-describedby={hint} onChange={(e) => edit(ix, { revenue: e.target.value })} /></Field>
              <Field label="Pax / covers" className="min-w-0"><Input inputMode="numeric" value={r.covers} aria-label={`Covers ${n}`} aria-invalid={covers == null} aria-describedby={hint} onChange={(e) => edit(ix, { covers: e.target.value })} /></Field>
            </div> : <p className="break-words text-[13px] text-mute">{validTakingsDate(r.date) ? shortDate(r.date) : r.printedDate || "Unverified date"} · {cents == null ? "Unverified amount" : aud(cents / 100, 2)} · {covers == null ? "Unverified covers" : `${num(covers)} covers`} · skipped</p>}
          </div>;
        })}
        {pages > 1 && <div className="flex items-center justify-between gap-2"><Button size="sm" variant="secondary" disabled={at === 0} onClick={() => setPage(at - 1)}>Previous</Button><span className="text-[12px] text-mute">Page {at + 1} of {pages}</span><Button size="sm" variant="secondary" disabled={at === pages - 1} onClick={() => setPage(at + 1)}>Next</Button></div>}
      </div>
      {!included.length && <p className="text-[13px] text-cinnabar">Include at least one valid day to save.</p>}
      {dates.length > 0 && existing.isFetching && <p className="text-[13px] text-mute">Checking earlier takings…</p>}
      {existing.isError && <div><ErrorNote error={existing.error} /><Button size="sm" variant="secondary" onClick={() => void existing.refetch()}>Check again</Button></div>}
      <label className={checkClass}><input type="checkbox" checked={reviewed} aria-label="Confirm takings review" onChange={(e) => setReviewed(e.target.checked)} /> I’ve checked the selected venue and the dates, GST-inclusive revenue and covers being saved.</label>
      {conflicts.length > 0 && <div className="space-y-2 rounded-[10px] bg-amber-soft p-3 text-[13px]">
        <details><summary className="cursor-pointer font-medium">{conflicts.length} existing {conflicts.length === 1 ? "day" : "days"} will be replaced</summary><ul className="mt-2 max-h-40 space-y-1 overflow-auto">{conflicts.map((old) => <li key={old.date}>{shortDate(old.date)} · {aud(old.revenue, 2)} · {num(old.covers)} covers · {old.source}</li>)}</ul></details>
        <label className={checkClass}><input type="checkbox" checked={replacement === signature} aria-label="Confirm replacement of existing takings" onChange={(e) => setReplacement(e.target.checked ? signature : "")} /> Replace existing takings on the listed dates. Amounts aren’t added together.</label>
      </div>}
      {save.isError && <div role="alert"><ErrorNote error={save.error} /></div>}
    </fieldset>
  </Modal>;
}
