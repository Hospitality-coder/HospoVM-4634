import { useRef, useState } from "react";
import { AlertTriangle, Camera, CheckCircle2, Download, FileSpreadsheet, RefreshCw, XCircle } from "lucide-react";
import { useImportApply, useImportParse, useImportScanStatus, useImportTemplate } from "@/queries/roster";
import { dayLabel, num, weekStart } from "@/lib/format";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Button, Field, Input, Modal, Pill, Select, Toggle } from "@/components/ui/kit";

import { useCan } from "@/lib/me";
import { errMsg } from "@/lib/api";
import { MIN_PASSWORD } from "../../shared/passwords";
import { isValidLoginName, normalizeLoginName } from "../../shared/identity";
import { DUTIES, DUTY_LABEL, type Duty } from "../../shared/roster-duty";
import { RosterDuty } from "./roster-duty";

type Parsed = Extract<NonNullable<ReturnType<typeof useImportParse>["data"]>, { mode: "ready" }>["data"];
type Row = Parsed["rows"][number];
type Edit = { date: string; start: string; end: string; station: string; duty: Duty | null };
const DEPARTMENTS = ["FOH", "Kitchen", "Bar", "Tea", "Management"] as const;
type Department = (typeof DEPARTMENTS)[number];
type Match = { kind: "skip" } | { kind: "existing"; userId: string } | { kind: "new"; fullName: string; department: Department };
const STATIONS = ["Floor", "Bar", "Host", "Wok", "Dim Sum", "Prep", "Dish", "Manager", "Tea Bar"];
const ACCEPT = ".pdf,.xlsx,.xlsm,.csv,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";
const generatedPassword = () => `${crypto.randomUUID().slice(0, 8)}-${crypto.randomUUID().slice(0, 8)}`;
const rowHours = (start: string, end: string, br: number) => {
  const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  return Math.max(0, ((minutes(end) - minutes(start) + 1440) % 1440 - br) / 60);
};

async function resizePhoto(f: File) {
  if (!(f.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(f.name))) return f;
  const url = URL.createObjectURL(f);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const ratio = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
    if (ratio === 1 && f.size <= 2 * 1024 * 1024 && /\.(jpe?g|png|webp)$/i.test(f.name)) return f;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * ratio);
    canvas.height = Math.round(image.naturalHeight * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) return f;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    return blob ? new File([blob], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } finally { URL.revokeObjectURL(url); }
}
type Mode = "replace" | "add";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function saveBase64(filename: string, base64: string, type: string) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function readBase64(f: File) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => reject(r.error ?? new Error("Couldn't read the file"));
    r.readAsDataURL(f);
  });
}

const weekLabel = (w: string) => dayLabel(w, { day: "numeric", month: "short", year: "numeric" });

export function RosterImportModal({ venueId, venueName, onClose, onDone }: { venueId: number; venueName: string; onClose: () => void; onDone: (weekStart: string) => void }) {
  const tpl = useImportTemplate();
  const parse = useImportParse();
  const apply = useImportApply();
  const mayCreate = useCan()("staff", "edit");
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<string | null>(null);
  const [templateData, setTemplateData] = useState<Parsed | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const scan = useImportScanStatus(jobId);
  const data = scan.data?.status === "ready" ? scan.data.data : templateData;
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [matches, setMatches] = useState<Record<string, Match | undefined>>({});
  const [removed, setRemoved] = useState<number[]>([]);
  const [edits, setEdits] = useState<Record<number, Edit | undefined>>({});
  const [editing, setEditing] = useState<Row | null>(null);
  const [password, setPassword] = useState(generatedPassword);
  const [showPassword, setShowPassword] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [created, setCreated] = useState<{ added: number; staffCreated: number; weeks: string[] } | null>(null);
  const reading = !!jobId && !scan.error && (!scan.data || scan.data.status === "reading");
  const problem = error ?? (scan.data?.status === "failed" ? scan.data.message : scan.error ? errMsg(scan.error) : null);
  const fetching = preparing || parse.isPending || reading;
  const isAI = data?.source === "ai";
  const needsReview = !!data?.checks?.warnings.length;
  const options = new Map(data?.team.map((p) => [p.id, p]) ?? []);
  const remaining = data?.rows.filter((r) => !removed.includes(r.row)) ?? [];
  const names = data?.unmatched.filter((p) => remaining.some((r) => r.staffKey === p.key && !r.userId)) ?? [];
  const unresolved = names.filter((p) => !matches[p.key]);
  const rows = remaining.map((r) => {
    const change = edits[r.row];
    const pick = r.userId ? undefined : matches[r.staffKey];
    const person = pick?.kind === "existing" ? options.get(pick.userId) : null;
    const newName = pick?.kind === "new" ? pick.fullName.trim() : "";
    const department = person?.department ?? (pick?.kind === "new" ? pick.department : null);
    const userId = person?.id ?? (newName ? `new:${r.staffKey}` : r.userId);
    const name = person?.name ?? (newName || r.name);
    const station = change?.station ?? (department ? (department === "Kitchen" ? "Wok" : "Floor") : r.station);
    const shift = { ...r, ...change, name, userId, station };
    const errors = change ? [] : [...r.errors];
    if (!userId && pick?.kind !== "skip" && r.staffError && !errors.includes(r.staffError)) errors.push(r.staffError);
    return { ...shift, skipped: pick?.kind === "skip", hours: shift.start && shift.end ? rowHours(shift.start, shift.end, r.breakMins) : 0, errors };
  });
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.skipped || r.errors.length || !r.userId) continue;
    const key = `${r.userId}|${r.date}|${r.start}`;
    if (seen.has(key)) r.errors.push("Duplicate staff, date and start time. Remove it or correct the time.");
    seen.add(key);
  }
  const good = rows.filter((r) => !r.skipped && r.userId && !r.errors.length);
  const invalid = rows.filter((r) => !r.skipped && r.errors.length).length;
  const excluded = removed.length + rows.filter((r) => r.skipped).length;
  const shown = rows.filter((r) => !onlyProblems || r.errors.length || r.skipped);
  const usedIds = new Set(good.map((r) => r.userId));
  const newStaff = names.flatMap(({ key }) => {
    const m = matches[key];
    return usedIds.has(`new:${key}`) && m?.kind === "new" ? [{ key: `new:${key}`, fullName: m.fullName.trim(), department: m.department }] : [];
  });
  const incompleteStaff = names.some(({ key }) => {
    const m = matches[key];
    return m?.kind === "new" && (!isValidLoginName(normalizeLoginName(m.fullName)) || !normalizeLoginName(m.fullName).includes(" "));
  });
  const aliases = names.flatMap(({ key }) => {
    const m = matches[key];
    const userId = m?.kind === "existing" ? m.userId : m?.kind === "new" ? `new:${key}` : null;
    return userId && good.some((r) => r.staffKey === key && r.userId === userId) ? [{ alias: key, userId }] : [];
  });
  const weeksInImport = new Set(good.map((r) => weekStart(r.date!)));
  const clashes = data?.weeks.filter((w) => w.existing > 0 && weeksInImport.has(w.weekStart)) ?? [];
  const needsChoice = clashes.length > 0;
  const effectiveMode: Mode | null = needsChoice ? mode : "add";
  const canImport = !fetching && !!effectiveMode && !!good.length && !unresolved.length && !incompleteStaff &&
    (!newStaff.length || password.length >= MIN_PASSWORD) && (!needsReview || reviewed);

  const onFile = async (f: File) => {
    if (f.size > 10 * 1024 * 1024) return toast("File is larger than 10 MB", "err");
    setFile(f.name);
    setPreparing(true);
    setTemplateData(null);
    setJobId(null);
    setError(null);
    setMode(null);
    setMatches({});
    setRemoved([]);
    setEdits({});
    setEditing(null);
    setOnlyProblems(false);
    setReviewed(false);
    try {
      const upload = await resizePhoto(f);
      const base64 = await readBase64(upload);
      parse.mutate({ venueId, filename: upload.name, base64 }, {
        onSuccess: (r) => r.mode === "ready" ? setTemplateData(r.data) : setJobId(r.jobId),
        onError: (e) => setError(errMsg(e)),
      });
    } catch {
      setError("Couldn't read that file. Try a PDF, JPG, PNG, or the Excel template.");
    } finally {
      setPreparing(false);
      if (fileRef.current) fileRef.current.value = "";
      if (photoRef.current) photoRef.current.value = "";
    }
  };

  const run = () => {
    if (!canImport || !effectiveMode) return;
    apply.mutate({
      venueId,
      mode: effectiveMode,
      newStaff,
      aliases,
      startingPassword: newStaff.length ? password : undefined,
      shifts: good.map((r) => ({ userId: r.userId!, date: r.date!, start: r.start!, end: r.end!, breakMins: r.breakMins, station: r.station, notes: r.notes, duty: r.duty })),
    }, {
      onSuccess: (r) => {
        if (r.weeks[0]) onDone(r.weeks[0]);
        toast(`Imported ${r.added} shift${r.added === 1 ? "" : "s"}${r.removed ? ` · replaced ${r.removed}` : ""}. They're unpublished.`);
        if (r.staffCreated) setCreated(r);
        else onClose();
      },
    });
  };

  if (created) return (
    <Modal open onClose={onClose} eyebrow="Roster import" title="Draft roster saved" footer={<Button onClick={onClose}>Done</Button>}>
      <p className="mb-4 text-[13px]">{created.added} shifts saved as drafts and {created.staffCreated} staff accounts created. Review the roster and press Publish when ready.</p>
      <p className="mb-2 text-[13px]">Share the starting password privately with the new staff. They sign in with their full name and must change it on first sign-in.</p>
      <Field label="Starting password"><Input readOnly value={password} onFocus={(e) => e.target.select()} /></Field>
    </Modal>
  );

  return (
    <Modal
      open
      wide
      onClose={onClose}
      eyebrow="Roster import"
      title={`Import shifts · ${venueName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          {data && (
            <Button loading={apply.isPending} disabled={!canImport || !!editing} onClick={run}>
              {!good.length ? "Nothing to import" : needsChoice && !mode ? "Choose Replace or Add" : `Import ${good.length} shift${good.length === 1 ? "" : "s"}`}
            </Button>
          )}
        </>
      }
    >
      <div className="mb-4 flex flex-col gap-3 rounded-[14px] bg-paper-2 p-4 sm:flex-row sm:items-center">
        <div className="flex-1 text-[12.5px] text-mute">
          <span className="font-medium text-ink">Already have a roster? Upload it below.</span> If you’re starting from scratch, the Excel template has staff and station dropdowns for {venueName}.
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={<Download className="size-4" />}
          loading={tpl.isPending}
          onClick={() => tpl.mutate({ venueId }, { onSuccess: (r) => saveBase64(r.filename, r.base64, XLSX) })}
        >
          Download template
        </Button>
      </div>

      <input
        ref={fileRef}
        aria-label="Roster file"
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
      />
      <input ref={photoRef} aria-label="Take a roster photo" type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {!data ? (
        <div>
        {problem && <p role="alert" className="mb-3 rounded-xl bg-cinnabar-soft px-4 py-3 text-[13px] text-cinnabar">{problem}</p>}
        <button
          disabled={fetching}
          onClick={() => fileRef.current?.click()}
          className="flex w-full flex-col items-center gap-2 rounded-[14px] border-2 border-dashed border-line px-6 py-8 text-[13px] text-mute hover:border-gold hover:text-ink disabled:opacity-60"
        >
          {fetching ? <RefreshCw className="size-6 animate-spin" /> : <FileSpreadsheet className="size-6" />}
          {fetching ? (
            <output className="text-center">
              <span className="block font-medium">{reading ? "Reading roster…" : "Checking file…"}</span>
              <span className="block text-[12px]">{file}{reading ? " · This may take a few minutes" : ""}</span>
            </output>
          ) : (
            <>
              <span className="font-medium text-ink">Upload a roster file</span>
              <span className="text-[12px]">PDF (1–3 pages), Excel, CSV or photo · up to 10 MB</span>
            </>
          )}
        </button>
        {!fetching && <Button variant="ghost" size="sm" className="mt-2" icon={<Camera className="size-4" />} onClick={() => photoRef.current?.click()}>Take photo</Button>}
        </div>
      ) : (
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <FileSpreadsheet className="size-4 text-mute" />
            <span className="max-w-[220px] truncate text-[13px] font-medium">{file}</span>
            <Pill tone="jade">{good.length} ready</Pill>
            {invalid > 0 && <Pill tone="red">{invalid} with problems</Pill>}
            {excluded > 0 && <Pill>{excluded} excluded</Pill>}
            {data.skipped > 0 && <Pill tone="mute">{data.skipped} example row{data.skipped === 1 ? "" : "s"} ignored</Pill>}
            <button className="ml-auto text-[12px] text-mute underline hover:text-ink" onClick={() => fileRef.current?.click()}>
              Upload a different file
            </button>
          </div>

          {data.checks && (
            <div className={cn("mb-3 rounded-xl px-4 py-3 text-[13px]", needsReview ? "bg-amber-soft" : "bg-jade-soft text-jade")}>
              <div className="flex items-center gap-2 font-semibold">
                {needsReview ? <AlertTriangle className="size-4" /> : <CheckCircle2 className="size-4" />}
                {num(data.checks.read, 2)} h read{data.checks.printed != null && ` · ${num(data.checks.printed, 2)} h on sheet`}
              </div>
              <p className="mt-1 text-[12px]">{data.checks.weekLabel ? `${data.checks.weekLabel} · ` : ""}Scan totals are before staff matching or edits. Check dates, times and highlight duties against the original.</p>
              {needsReview && <>
                <ul className="mt-2 max-h-32 list-disc overflow-auto pl-5 text-[12px]">{data.checks.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
                <label className="mt-2 flex gap-2 text-[12px]">
                  <input aria-label="I've checked the scan warnings" type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} /> I've checked the scan warnings
                </label>
              </>}
            </div>
          )}
          {names.length > 0 && (
            <section className="mb-4 rounded-xl border border-line bg-paper-2/30 p-4">
              <h3 className="text-[14px] font-semibold">Names to sort out {unresolved.length ? `· ${unresolved.length} left` : ""}</h3>
              <p className="mb-3 mt-1 text-[12px] text-mute">Match, create or skip each name. Confirmed matches are remembered for this venue.</p>
              <div className="max-h-[360px] space-y-3 overflow-auto pr-1">
                {names.map(({ key, name, candidates }) => {
                  const m = matches[key];
                  const candidateIds = new Set(candidates.map((p) => p.id));
                  const setMatch = (v: Match | undefined) => setMatches((prev) => ({ ...prev, [key]: v }));
                  return <div key={key} className="rounded-lg border border-line bg-card p-3">
                    <Field label={name} hint={`${remaining.filter((r) => r.staffKey === key).length} shift(s)`}>
                      <Select value={m?.kind === "existing" ? m.userId : m?.kind ?? ""} onChange={(e) => {
                        const value = e.target.value;
                        if (value === "skip") setMatch({ kind: "skip" });
                        else if (value === "new") setMatch({ kind: "new", fullName: name, department: "FOH" });
                        else setMatch(value ? { kind: "existing", userId: value } : undefined);
                      }}>
                        <option value="">Choose how to handle {name}</option>
                        {candidates.length > 0 && <optgroup label="Possible matches">{candidates.map((p) => <option value={p.id} key={p.id}>{p.name}</option>)}</optgroup>}
                        <optgroup label="Other staff at this venue">{data.team.filter((p) => !candidateIds.has(p.id)).map((p) => <option value={p.id} key={p.id}>{p.name}</option>)}</optgroup>
                        {mayCreate && <option value="new">Add as new staff</option>}
                        <option value="skip">Skip this person's shifts</option>
                      </Select>
                    </Field>
                    {m?.kind === "new" && <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <Field label="Full name for sign-in"><Input value={m.fullName} maxLength={80} onChange={(e) => setMatch({ ...m, fullName: e.target.value })} /></Field>
                      <Field label="Department"><Select value={m.department} onChange={(e) => setMatch({ ...m, department: e.target.value as Department })}>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</Select></Field>
                    </div>}
                  </div>;
                })}
              </div>
              {incompleteStaff && <p className="mt-2 text-[12px] text-cinnabar">Enter a valid full name for each new staff member.</p>}
              {newStaff.length > 0 && <div className="mt-3">
                <Field label="Starting password" hint="Share privately with new staff. They must change it when they first sign in.">
                  <Input type={showPassword ? "text" : "password"} autoComplete="new-password" maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
                <button type="button" className="mt-1 text-[12px] underline" onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide password" : "Show password"}</button>
              </div>}
            </section>
          )}
          {editing && <ShiftReviewEditor key={editing.row} row={editing} weeks={data.weeks.map((w) => w.weekStart)} onClose={() => setEditing(null)} onSave={(edit) => {
            setEdits((prev) => ({ ...prev, [editing.row]: edit })); setEditing(null);
          }} />}
          {!data.headerFound && (
            <div className="mb-3 flex gap-2 rounded-[12px] bg-amber-soft px-3 py-2.5 text-[12.5px] text-ink">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" />
              <span>We couldn't find the header row (Date, Staff name, Start, End…). Columns were read in template order — check the preview carefully, or use the template.</span>
            </div>
          )}
          {invalid > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-3 rounded-[12px] bg-cinnabar-soft/40 px-3 py-2.5 text-[12.5px]">
              <XCircle className="size-4 shrink-0 text-cinnabar" />
              <span className="flex-1">Rows with problems won't be imported. Correct them or import the rest.</span>
              <span className="flex items-center gap-2 text-[12px] text-mute">
                Only show problems
                <Toggle checked={onlyProblems} onChange={setOnlyProblems} />
              </span>
            </div>
          )}

          {rows.length > 0 ? (
            <>
            <ul className="scroll-thin max-h-[340px] divide-y divide-line/70 overflow-auto rounded-[12px] border border-line sm:hidden">
              {shown.map((r) => {
                const bad = r.errors.length > 0;
                return (
                  <li key={r.row} className={cn("flex gap-3 px-3 py-2.5 text-[12.5px]", bad && "bg-cinnabar-soft/25")}>
                    <span className="tnum w-6 shrink-0 text-mute">{r.row}</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{r.name ?? <span className="text-mute">{r.raw.staff || "No name"}</span>}</div>
                      <div className="tnum text-mute">
                        {r.date ? dayLabel(r.date, { weekday: "short", day: "numeric", month: "short" }) : r.raw.date || "No date"} · {r.start ?? r.raw.start ?? "?"}–{r.end ?? r.raw.end ?? "?"} · {r.station}
                      </div>
                      <RosterDuty duty={r.duty} />
                      {r.skipped && <div className="text-mute">Skipped</div>}
                      {isAI && !r.skipped && <RowActions row={r} onEdit={setEditing} onRemove={(id) => setRemoved((prev) => [...prev, id])} />}
                      {r.errors.map((e) => (
                        <div key={e} className="mt-0.5 flex gap-1 text-cinnabar">
                          <XCircle className="mt-0.5 size-3.5 shrink-0" />
                          {e}
                        </div>
                      ))}
                    </div>
                    {!bad && !r.skipped && <CheckCircle2 aria-label="OK" className="size-4 shrink-0 text-jade" />}
                  </li>
                );
              })}
            </ul>
            <div className="scroll-thin hidden max-h-[340px] overflow-auto rounded-[12px] border border-line sm:block">
              <table className="w-full min-w-[640px] border-collapse text-[12.5px]">
                <thead className="sticky top-0 bg-paper-2 text-left text-[11px] uppercase tracking-wider text-mute">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Row</th>
                    <th className="px-3 py-2 font-semibold">Date</th>
                    <th className="px-3 py-2 font-semibold">Staff</th>
                    <th className="px-3 py-2 font-semibold">Time</th>
                    <th className="px-3 py-2 font-semibold">Station</th>
                    <th className="px-3 py-2 font-semibold">Check</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const bad = r.errors.length > 0;
                    return (
                      <tr key={r.row} className={cn("border-t border-line/70 align-top", bad && "bg-cinnabar-soft/25")}>
                        <td className="tnum px-3 py-2 text-mute">{r.row}</td>
                        <td className="whitespace-nowrap px-3 py-2">{r.date ? dayLabel(r.date, { weekday: "short", day: "numeric", month: "short" }) : <span className="text-mute">{r.raw.date || "—"}</span>}</td>
                        <td className="whitespace-nowrap px-3 py-2">{r.name ?? <span className="text-mute">{r.raw.staff || "—"}</span>}</td>
                        <td className="tnum whitespace-nowrap px-3 py-2">
                          {r.start ?? r.raw.start ?? "?"}–{r.end ?? r.raw.end ?? "?"}
                          {!bad && <span className="ml-1 text-mute">· {num(r.hours, 1)}h</span>}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">{r.station}<div><RosterDuty duty={r.duty} /></div></td>
                        <td className="px-3 py-2">
                          {r.skipped ? <span className="text-mute">Skipped</span> : bad ? (
                            <ul className="space-y-0.5 text-cinnabar">
                              {r.errors.map((e) => (
                                <li key={e} className="flex gap-1">
                                  <XCircle className="mt-0.5 size-3.5 shrink-0" />
                                  {e}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <CheckCircle2 aria-label="OK" className="size-4 text-jade" />
                          )}
                          {isAI && !r.skipped && <RowActions row={r} onEdit={setEditing} onRemove={(id) => setRemoved((prev) => [...prev, id])} />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          ) : (
            <p className="rounded-[12px] border border-line px-4 py-6 text-center text-[13px] text-mute">No shift rows found in this file.</p>
          )}

          {good.length > 0 && needsChoice && (
            <div className="mt-4 rounded-[14px] border border-gold/60 bg-gold-soft/30 p-4">
              <div className="mb-1 text-[13.5px] font-semibold">Some of these weeks already have shifts</div>
              <ul className="mb-3 space-y-1 text-[12.5px]">
                {clashes.map((w) => (
                  <li key={w.weekStart} className="flex flex-wrap gap-x-2">
                    <span className="font-medium">Week of {weekLabel(w.weekStart)}</span>
                    <span className="text-mute">
                      {w.incoming} in file · {w.existing} already rostered{w.existingPublished ? ` (${w.existingPublished} published)` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="grid gap-2 sm:grid-cols-2">
                <Choice
                  active={mode === "replace"}
                  onClick={() => setMode("replace")}
                  title="Replace those weeks"
                  text={`Deletes the ${clashes.reduce((a, w) => a + w.existing, 0)} existing shift${clashes.reduce((a, w) => a + w.existing, 0) === 1 ? "" : "s"} in ${clashes.length === 1 ? "that week" : "those weeks"}, then imports the file.`}
                />
                <Choice active={mode === "add"} onClick={() => setMode("add")} title="Add to existing shifts" text="Keeps what's there and adds the shifts from the file." />
              </div>
              {mode === "replace" && clashes.some((w) => w.existingPublished > 0) && (
                <p className="mt-2 text-[12px] text-cinnabar">Published shifts will be removed too — staff will see the new roster once you publish again.</p>
              )}
            </div>
          )}
          {removed.length > 0 && <button type="button" className="mt-2 text-[12px] underline" onClick={() => setRemoved((ids) => ids.slice(0, -1))}>Undo last removal</button>}
          {good.length > 0 && <p className="mt-3 text-[12px] text-mute">Imported shifts arrive unpublished. Staff only see them after you press Publish.</p>}
        </div>
      )}
    </Modal>
  );
}

function Choice({ active, onClick, title, text }: { active: boolean; onClick: () => void; title: string; text: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn("rounded-[12px] border bg-card px-3 py-2.5 text-left transition", active ? "border-ink ring-1 ring-ink" : "border-line hover:border-gold")}
    >
      <div className="text-[13px] font-semibold">{title}</div>
      <div className="text-[12px] text-mute">{text}</div>
    </button>
  );
}

function RowActions({ row, onEdit, onRemove }: { row: Row; onEdit: (row: Row) => void; onRemove: (id: number) => void }) {
  return <div className="mt-1 flex gap-2 whitespace-nowrap text-[11px]">
    <button type="button" className="underline" aria-label={`Edit shift row ${row.row}`} onClick={() => onEdit(row)}>Edit</button>
    <button type="button" className="text-cinnabar underline" aria-label={`Exclude shift row ${row.row}`} onClick={() => onRemove(row.row)}>Exclude</button>
  </div>;
}

function ShiftReviewEditor({ row, weeks, onSave, onClose }: { row: Row; weeks: string[]; onSave: (edit: Edit) => void; onClose: () => void }) {
  const [edit, set] = useState<Edit>({ date: row.date ?? "", start: row.start ?? "", end: row.end ?? "", station: row.station, duty: row.duty });
  const date = new Date(`${edit.date}T00:00:00Z`);
  const dateValid = Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === edit.date && weeks.includes(weekStart(edit.date));
  const valid = dateValid && !!edit.start && !!edit.end && rowHours(edit.start, edit.end, row.breakMins) > 0 && STATIONS.includes(edit.station);
  return <section className="mb-4 rounded-xl border border-gold bg-card p-4">
    <h3 className="mb-3 text-[14px] font-semibold">Edit row {row.row} · {row.name ?? row.raw.staff}</h3>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <Field label="Shift date"><Input type="date" value={edit.date} onChange={(e) => set({ ...edit, date: e.target.value })} /></Field>
      <Field label="Start time"><Input type="time" value={edit.start} onChange={(e) => set({ ...edit, start: e.target.value })} /></Field>
      <Field label="End time"><Input type="time" value={edit.end} onChange={(e) => set({ ...edit, end: e.target.value })} /></Field>
      <Field label="Station"><Select value={edit.station} onChange={(e) => set({ ...edit, station: e.target.value })}>{STATIONS.map((s) => <option key={s}>{s}</option>)}</Select></Field>
      <Field label="Duty"><Select value={edit.duty ?? ""} onChange={(e) => set({ ...edit, duty: e.target.value as Duty || null })}><option value="">None</option>{DUTIES.map((d) => <option key={d} value={d}>{DUTY_LABEL[d]}</option>)}</Select></Field>
    </div>
    {!dateValid && <p className="mt-2 text-[12px] text-cinnabar">Choose a date in one of the weeks in the scan.</p>}
    <div className="mt-3 flex gap-2"><Button size="sm" onClick={() => onSave(edit)} disabled={!valid}>Save row</Button><Button size="sm" variant="secondary" onClick={onClose}>Cancel edit</Button></div>
  </section>;
}
