import { useRef, useState, type ChangeEvent } from "react";
import { AlertTriangle, Camera, FileSpreadsheet, FileUp } from "lucide-react";
import { Button, ErrorNote, Field, Input, Loading, Modal, Pill, Select } from "@/components/ui/kit";
import { errMsg } from "@/lib/api";
import { aud, num, shortDate } from "@/lib/format";
import type { VenueLite } from "@/lib/venue";
import { useProductExisting, useProductPreview, useProductScan, useSaveProductSales } from "@/queries/product-sales";
import { PRODUCT_GROUP_LABEL, PRODUCT_GROUPS, SALES_DAY_LIMIT, SALES_UPLOAD_LIMIT, placeholderLine, quantityMilli, salesCents, salesKey, summaryLine, type ProductGroup, type SalesPreview, type SalesReviewRow } from "../../shared/product-sales";

type Source = "csv" | "pdf" | "photo";
type Upload = { filename: string; source: Source; venue: VenueLite };
type Props = { venues: VenueLite[]; initialVenue: number | null; onClose: () => void; onDone: (venueId: number, dates: string[], count: number) => void };
const PAGE_SIZE = 10;
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const readFile = (f: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
  r.onerror = () => reject(new Error("Couldn’t read the chosen file."));
  r.readAsDataURL(f);
});

async function preparePhoto(f: File) {
  const standard = /\.(?:jpe?g|png|webp)$/i.test(f.name);
  if (standard && f.size <= 4 * 1024 * 1024) return f;
  const url = URL.createObjectURL(f);
  try {
    const image = new Image(); image.src = url;
    await image.decode();
    const ratio = Math.min(1, 3200 / Math.max(image.naturalHeight, image.naturalWidth));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio)); canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.94));
    if (!blob) throw new Error();
    return new File([blob], `${f.name.replace(/\.[^.]+$/, "").slice(0, 245) || "photo"}.jpg`, { type: "image/jpeg" });
  } catch { throw new Error("Couldn’t open this photo. Try a JPEG, PNG or WebP of the itemised product screen."); }
  finally { URL.revokeObjectURL(url); }
}

export function ProductSalesImport({ venues, initialVenue, onClose, onDone }: Props) {
  const [venueId, setVenueId] = useState(initialVenue);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [csvReview, setCsvReview] = useState<SalesPreview | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const csvRef = useRef<HTMLInputElement>(null), fileRef = useRef<HTMLInputElement>(null), cameraRef = useRef<HTMLInputElement>(null);
  const preview = useProductPreview();
  const scan = useProductScan(scanId);
  const data = csvReview ?? (scan.data?.status === "ready" ? scan.data.data : null);
  const busy = reading || preview.isPending || (!!scanId && !scan.isError && (!scan.data || scan.data.status === "reading"));
  const scanError = scan.isError && !data ? errMsg(scan.error) : scan.data?.status === "failed" ? scan.data.message : "";
  if (upload && data) return <SalesReview upload={upload} data={data} onClose={onClose} onDone={onDone} onReset={() => { setUpload(null); setCsvReview(null); setScanId(null); setError(""); }} />;

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = "";
    const venue = venues.find((v) => v.id === venueId);
    if (!file || !venue || busy) return;
    const source: Source = /\.csv$/i.test(file.name) ? "csv" : /\.pdf$/i.test(file.name) ? "pdf" : "photo";
    setError(""); setScanId(null); setReading(true);
    try {
      if (file.size > (source === "photo" ? 25 * 1024 * 1024 : SALES_UPLOAD_LIMIT)) throw new Error("Choose a report up to 8 MB or a photo up to 25 MB before resizing.");
      const prepared = source === "photo" ? await preparePhoto(file) : file;
      if (!prepared.size || prepared.size > SALES_UPLOAD_LIMIT) throw new Error("Choose a readable, non-empty file up to 8 MB.");
      const filename = prepared.name.length > 255 ? `${prepared.name.slice(0, 220)}.${prepared.name.split(".").pop()?.slice(0, 10)}` : prepared.name;
      setUpload({ filename, source, venue });
      const result = await preview.mutateAsync({ venueId: venue.id, filename, base64: await readFile(prepared) });
      if (result.mode === "ready") setCsvReview(result.data);
      else setScanId(result.jobId);
    } catch (e) { setError(errMsg(e)); }
    finally { setReading(false); }
  }
  return <Modal open title="Import product sales" eyebrow="Top Selling Products" onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
    <Field label="Import into venue"><Select value={venueId ?? ""} disabled={busy} onChange={(e) => { setVenueId(Number(e.target.value) || null); setError(""); setScanId(null); }}>
      <option value="" disabled>Select a venue</option>{venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
    </Select></Field>
    <p className="my-4 text-[13px] text-mute">Use a product-level report with item names, quantities and totals including GST. Category summaries and pie charts can’t be imported.</p>
    <div className="flex flex-wrap gap-2">
      <Button disabled={!venueId || busy} onClick={() => csvRef.current?.click()}><FileSpreadsheet className="size-4" /> Upload CSV</Button>
      <Button variant="secondary" disabled={!venueId || busy} onClick={() => fileRef.current?.click()}><FileUp className="size-4" /> Upload PDF or photo</Button>
      <Button variant="secondary" disabled={!venueId || busy} onClick={() => cameraRef.current?.click()}><Camera className="size-4" /> Take photo</Button>
    </div>
    <input className="hidden" aria-label="Product sales CSV" type="file" ref={csvRef} accept=".csv,text/csv" onChange={choose} />
    <input className="hidden" aria-label="Product sales PDF or photo" type="file" ref={fileRef} accept=".pdf,application/pdf,image/*" onChange={choose} />
    <input className="hidden" aria-label="Photograph product sales" type="file" ref={cameraRef} accept="image/*" capture="environment" onChange={choose} />
    <p className="mt-4 text-[12px] text-mute">PDFs: 1–5 pages. For photos, fill the frame with the itemised table and keep headings and totals visible.</p>
    {busy && <Loading label={scanId ? "Reading the report with AI. This can take up to two minutes…" : "Opening the report…"} />}
    {(error || scanError) && <div className="mt-4" role="alert"><ErrorNote error={new Error(error || scanError)} /></div>}
  </Modal>;
}

const reviewRow = (r: SalesReviewRow, fallbackDate: string) => ({ name: r.name.trim(), date: r.date || fallbackDate, group: r.group, category: r.category.trim(), quantityMilli: quantityMilli(r.quantity), totalCents: salesCents(r.total) });

function rowIssues(r: ReturnType<typeof reviewRow>, source: Source) {
  const fields = {
    product: !r.name || r.name.length > 240 || summaryLine(r.name),
    date: !isDate(r.date),
    category: r.category.length > 120,
    quantity: r.quantityMilli == null,
    total: r.totalCents == null,
  };
  const descriptions = [
    fields.product && "Enter a product name (not a report total).",
    fields.date && "Enter a valid sale date.",
    fields.category && "Shorten the menu category to 120 characters.",
    fields.quantity && "Quantity must be a number.",
    fields.total && "Total incl. GST must be a valid amount.",
    placeholderLine(r.name) && "Product looks like a POS placeholder.",
    source !== "csv" && !!r.category && salesCents(r.category) != null && "Menu category looks like an amount. Check for shifted columns.",
  ].filter((v): v is string => typeof v === "string");
  return { fields, descriptions, blocking: Object.values(fields).some(Boolean) };
}

function downloadSkipped(upload: Upload, skipped: { i: number; r: SalesReviewRow; date: string; reasons: string[] }[]) {
  const csvCell = (value: string) => `"${(/^[\s\uFEFF]*[=+\-@\t\r\n＝＋－＠]/.test(value) ? "'" + value : value).replace(/"/g, '""')}"`;
  const rows = [["Line", "Venue", "Source file", "Product", "Sale date", "Group", "Menu category", "Quantity", "Total incl. GST", "Review notes"],
    ...skipped.map(({ i, r, date, reasons }) => [String(i + 1), upload.venue.name, upload.filename, r.name, date, PRODUCT_GROUP_LABEL[r.group], r.category, r.quantity, r.total, reasons.join(" ") || "Excluded during review."])];
  const url = URL.createObjectURL(new Blob(["\uFEFF", rows.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "skipped-product-sales.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SalesReview({ upload, data, onClose, onDone, onReset }: { upload: Upload; data: SalesPreview; onClose: Props["onClose"]; onDone: Props["onDone"]; onReset: () => void }) {
  const [rows, setRows] = useState(() => data.rows.map((r) => ({ ...r, included: true })));
  const [fallback, setFallback] = useState(data.suggestedDate);
  const [confirmedDate, setConfirmedDate] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [confirmedReplace, setConfirmedReplace] = useState("");
  const [page, setPage] = useState(0);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [focusedLine, setFocusedLine] = useState<number | null>(null);
  const save = useSaveProductSales();
  const review = rows.map((r, i) => {
    const parsed = reviewRow(r, fallback);
    return { i, r, parsed, ...rowIssues(parsed, upload.source) };
  });
  const included = review.filter(({ r }) => r.included);
  const needsFallback = included.some(({ r }) => !r.date);
  const parsed = included.map((line) => line.parsed);
  const invalid = included.filter((line) => line.blocking).length;
  const flagged = review.filter((line) => line.descriptions.length > 0);
  const flaggedIncluded = flagged.filter(({ r }) => r.included);
  const excluded = review.filter(({ r }) => !r.included);
  const dates = [...new Set(parsed.map((r) => r.date).filter(isDate))].sort();
  const canCheck = dates.length <= SALES_DAY_LIMIT && (!needsFallback || isDate(fallback));
  const existing = useProductExisting(upload.venue.id, canCheck ? dates : []);
  const conflicts = [...(existing.data ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const signature = JSON.stringify([dates, conflicts]);
  const qty = parsed.reduce((n, a) => n + (a.quantityMilli ?? 0), 0);
  const cents = parsed.reduce((n, a) => n + (a.totalCents ?? 0), 0);
  const storeMatches = (s: string) => [upload.venue.name, upload.venue.shortName].some((v) => salesKey(s) === salesKey(v) || (salesKey(v).length >= 4 && salesKey(s).includes(salesKey(v))));
  const wrongStore = data.stores.some((s) => !storeMatches(s)) || data.stores.length > 1;
  const warnings = [...data.warnings, ...(wrongStore ? ["The report’s store may not match the selected venue or may cover multiple stores. Check before saving."] : [])];
  const canSave = !!parsed.length && !invalid && canCheck && (!needsFallback || confirmedDate === fallback) && reviewed && !!existing.data && !existing.isFetching && !existing.isError && (!conflicts.length || confirmedReplace === signature) && !save.isPending;
  // Let someone finish typing before a corrected row leaves the flagged view.
  const shownRows = flaggedOnly ? review.filter((line) => line.descriptions.length > 0 || line.i === focusedLine) : review;
  const pages = Math.ceil(shownRows.length / PAGE_SIZE);
  const shownPage = Math.min(page, Math.max(0, pages - 1));
  const canSkip = flaggedIncluded.length > 0 && flaggedIncluded.length < included.length && !save.isPending;
  const saveLabel = conflicts.length ? (excluded.length ? `Replace & save ${included.length}` : "Replace & save") : (excluded.length ? `Save ${included.length} included ${included.length === 1 ? "line" : "lines"}` : "Save sales");
  const breakdown = PRODUCT_GROUPS.map((group) => ({ group, ...parsed.filter((r) => r.group === group).reduce((t, r) => ({ lines: t.lines + 1, qty: t.qty + (r.quantityMilli ?? 0), cents: t.cents + (r.totalCents ?? 0) }), { lines: 0, qty: 0, cents: 0 }) })).filter((r) => r.lines);
  function edit(i: number, changes: Partial<(typeof rows)[number]>) {
    setReviewed(false);
    setRows((before) => before.map((r, ix) => ix === i ? { ...r, ...changes } : r));
  }
  function skipFlagged() {
    if (!canSkip) return;
    const ids = new Set(flaggedIncluded.map(({ i }) => i));
    setRows((before) => before.map((r, i) => ids.has(i) ? { ...r, included: false } : r));
    setConfirmedReplace("");
    setFlaggedOnly(true);
    setPage(0);
  }
  async function submit() {
    if (!canSave) return;
    try {
      const result = await save.mutateAsync({ venueId: upload.venue.id, source: upload.source, filename: upload.filename, rows: parsed.map((r) => ({ ...r, quantityMilli: r.quantityMilli!, totalCents: r.totalCents! })), replaceIds: conflicts.map((r) => r.id) });
      onDone(upload.venue.id, result.dates, result.savedRows);
    } catch { setConfirmedReplace(""); void existing.refetch(); }
  }
  const check = "flex items-start gap-2 text-[13px] text-ink [&>input]:mt-0.5 [&>input]:size-4 [&>input]:shrink-0 [&>input]:accent-cinnabar";
  return <Modal open wide title="Review product sales" eyebrow={upload.venue.shortName} onClose={() => { if (!save.isPending) onClose(); }} footer={<><Button variant="secondary" disabled={save.isPending} onClick={onReset}>Change file</Button><Button loading={save.isPending} disabled={!canSave} onClick={submit}>{save.isPending ? "Saving…" : saveLabel}</Button></>}>
    <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
      <div className="text-[13px] text-mute"><p className="break-all"><strong className="text-ink">{upload.venue.name}</strong> · {upload.filename}</p>{data.stores.length > 0 && <p className="mt-1">Store on report: {data.stores.join(", ")}</p>}{upload.source !== "csv" && <p className="mt-1">Read by AI. Compare the products and amounts with the original before saving.</p>}</div>
      <div className="rounded-[10px] border border-line bg-paper-2/70 p-3 text-[13px]">
        <div className="font-semibold tabular-nums">{included.length} of {rows.length} lines · {num(qty / 1000, 3)} sold · {aud(cents / 100, 2)} incl. GST</div>
        {breakdown.length > 1 && <details className="mt-1.5 text-mute"><summary className="cursor-pointer">Totals by group</summary><ul className="mt-1.5 space-y-1">{breakdown.map((r) => <li key={r.group}>{PRODUCT_GROUP_LABEL[r.group]}: {num(r.qty / 1000, 3)} sold · {aud(r.cents / 100, 2)} incl. GST</li>)}</ul></details>}
        {(data.reportedQuantity != null || data.reportedCents != null) && <div className="mt-1 text-mute">Printed totals: {data.reportedQuantity != null ? `${num(data.reportedQuantity / 1000, 3)} sold` : "Quantity not shown"} · {data.reportedCents != null ? `${aud(data.reportedCents / 100, 2)} incl. GST` : "GST-inclusive total not shown"}</div>}
      </div>
      {needsFallback && <div className="space-y-2 rounded-[10px] border border-line p-3">
        <Field label="Sale date for lines without a date" className="max-w-60"><Input type="date" value={fallback} onChange={(e) => { setFallback(e.target.value); setConfirmedDate(""); setReviewed(false); }} /></Field>
        {isDate(fallback) && <label className={check}><input type="checkbox" aria-label="Confirm sale date" checked={confirmedDate === fallback} onChange={(e) => setConfirmedDate(e.target.checked ? fallback : "")} /> I confirm {shortDate(fallback)} is the sale date for lines without a date.</label>}
      </div>}
      {!!warnings.length && <ul className="space-y-1 rounded-[10px] bg-amber-soft p-3 text-[12.5px] text-ink">{warnings.map((w) => <li className="flex items-start gap-2" key={w}><AlertTriangle className="mt-0.5 size-4 shrink-0" />{w}</li>)}</ul>}
      {(flagged.length > 0 || flaggedOnly || excluded.length > 0) && <div className="space-y-2 rounded-[10px] border border-line p-3 text-[13px]">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={!flaggedOnly ? "ink" : "secondary"} aria-pressed={!flaggedOnly} onClick={() => { setFlaggedOnly(false); setPage(0); }}>All lines ({rows.length})</Button>
          <Button size="sm" variant={flaggedOnly ? "ink" : "secondary"} aria-pressed={flaggedOnly} onClick={() => { setFlaggedOnly(true); setPage(0); }}>Flagged only ({flagged.length})</Button>
        </div>
        {flaggedIncluded.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2">
          <p>{invalid > 0 ? <strong className="text-cinnabar">{invalid} {invalid === 1 ? "line needs" : "lines need"} correction. </strong> : null}{flaggedIncluded.length} included {flaggedIncluded.length === 1 ? "line flagged" : "lines flagged"} for review.</p>
          <Button size="sm" variant="secondary" disabled={!canSkip} onClick={skipFlagged}>Skip flagged &amp; save</Button>
          {flaggedIncluded.length === included.length && <p className="w-full text-mute">Every included line is flagged. Correct or verify at least one line to save.</p>}
        </div>}
        {excluded.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2">
          <output><strong>{excluded.length} skipped.</strong> These lines won’t be saved or counted in totals.</output>
          <Button size="sm" variant="secondary" onClick={() => downloadSkipped(upload, excluded.map(({ i, r, parsed, descriptions }) => ({ i, r, date: parsed.date, reasons: descriptions })))}>Download skipped CSV</Button>
        </div>}
      </div>}
      <div className="space-y-2">
        {flaggedOnly && !shownRows.length && <p className="text-[13px] text-mute">No flagged lines. Switch to All lines to see the full report.</p>}
        {shownRows.slice(shownPage * PAGE_SIZE, (shownPage + 1) * PAGE_SIZE).map(({ r, i, fields, blocking, descriptions }) => {
          const n = i + 1;
          return <div key={i} onFocusCapture={() => setFocusedLine(i)} onBlurCapture={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocusedLine(null); }} className={`rounded-[10px] border px-3 py-2.5 ${r.included && blocking ? "border-cinnabar/55" : "border-line"}`}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="flex items-center gap-2 text-[12px] text-mute">Line {n} {descriptions.length > 0 && <Pill tone="amber">{blocking ? "Needs correction" : "Check this line"}</Pill>}</span><label className={check}><input type="checkbox" aria-label={`Include line ${n}`} checked={r.included} onChange={(e) => edit(i, { included: e.target.checked })} /> Include line {n}</label></div>
            {descriptions.length > 0 && <ul id={`product-line-issues-${n}`} className={`mb-2 list-inside list-disc text-[12px] ${r.included && blocking ? "text-cinnabar" : "text-mute"}`}>{descriptions.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
            {r.included ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Field label="Product" className="col-span-2"><Input value={r.name} maxLength={240} aria-label={`Product ${n}`} aria-invalid={fields.product} aria-describedby={fields.product ? `product-line-issues-${n}` : undefined} onChange={(e) => edit(i, { name: e.target.value })} /></Field>
              <Field label="Sale date" className="col-span-2 sm:col-span-1"><Input type="date" value={r.date || fallback} aria-label={`Sale date ${n}`} aria-invalid={fields.date} aria-describedby={fields.date ? `product-line-issues-${n}` : undefined} onChange={(e) => edit(i, { date: e.target.value })} /></Field>
              <Field label="Group"><Select value={r.group} aria-label={`Group ${n}`} onChange={(e) => edit(i, { group: e.target.value as ProductGroup })}>{PRODUCT_GROUPS.map((g) => <option key={g} value={g}>{PRODUCT_GROUP_LABEL[g]}</option>)}</Select></Field>
              <Field label="Menu category" className="sm:col-span-2"><Input value={r.category} maxLength={120} placeholder="Uncategorised" aria-label={`Menu category ${n}`} aria-invalid={fields.category} aria-describedby={fields.category ? `product-line-issues-${n}` : undefined} onChange={(e) => edit(i, { category: e.target.value })} /></Field>
              <Field label="Quantity"><Input inputMode="decimal" value={r.quantity} aria-label={`Quantity ${n}`} aria-invalid={fields.quantity} aria-describedby={fields.quantity ? `product-line-issues-${n}` : undefined} onChange={(e) => edit(i, { quantity: e.target.value })} /></Field>
              <Field label="Total incl. GST"><Input inputMode="decimal" value={r.total} aria-label={`GST-inclusive total ${n}`} aria-invalid={fields.total} aria-describedby={fields.total ? `product-line-issues-${n}` : undefined} onChange={(e) => edit(i, { total: e.target.value })} /></Field>
            </div> : <div className="break-words text-[13px] text-mute">{r.name} · excluded</div>}
          </div>;
        })}
        {pages > 1 && <div className="flex items-center justify-between gap-2"><Button size="sm" variant="secondary" disabled={shownPage === 0} onClick={() => setPage(shownPage - 1)}>Previous</Button><span className="text-[12px] text-mute">Page {shownPage + 1} of {pages}</span><Button size="sm" variant="secondary" disabled={shownPage === pages - 1} onClick={() => setPage(shownPage + 1)}>Next</Button></div>}
      </div>
      {!included.length && <p className="text-[13px] text-cinnabar">Include at least one product line to save.</p>}
      {dates.length > SALES_DAY_LIMIT && <p className="text-[13px] text-cinnabar">Use at most {SALES_DAY_LIMIT} sale dates per import.</p>}
      {canCheck && dates.length > 0 && existing.isFetching && <p className="text-[13px] text-mute">Checking for earlier imports…</p>}
      {existing.isError && <div><ErrorNote error={existing.error} /><Button variant="secondary" size="sm" onClick={() => void existing.refetch()}>Check again</Button></div>}
      <label className={check}><input type="checkbox" aria-label="Confirm product report review" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} /> I’ve checked the products, quantities, dates and GST-inclusive totals for this venue.</label>
      {!!conflicts.length && <label className={`${check} rounded-[10px] bg-amber-soft p-3`}><input type="checkbox" aria-label="Confirm replacement of existing reports" checked={confirmedReplace === signature} onChange={(e) => setConfirmedReplace(e.target.checked ? signature : "")} /> <span>Replace the existing report{conflicts.length === 1 ? "" : "s"} for {conflicts.map((r) => shortDate(r.date)).join(", ")}. This replaces all product lines on those dates for {upload.venue.shortName}.{excluded.length > 0 && " Only the included lines will remain; skipped lines are not carried over from the old report."}</span></label>}
      {save.isError && <div role="alert"><ErrorNote error={save.error} /></div>}
    </fieldset>
  </Modal>;
}
