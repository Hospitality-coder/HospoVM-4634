import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, RefreshCw, XCircle } from "lucide-react";
import { useImportApply, useImportParse, useImportTemplate } from "@/queries/roster";
import { dayLabel, num } from "@/lib/format";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Button, Modal, Pill, Toggle } from "@/components/ui/kit";

type Parsed = NonNullable<ReturnType<typeof useImportParse>["data"]>;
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
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<string | null>(null);
  const [data, setData] = useState<Parsed | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);

  const clashes = data?.weeks.filter((w) => w.existing > 0) ?? [];
  const needsChoice = clashes.length > 0;
  const effectiveMode: Mode | null = needsChoice ? mode : "add";
  const good = data?.rows.filter((r) => !r.errors.length) ?? [];
  const shown = (data?.rows ?? []).filter((r) => !onlyProblems || r.errors.length);

  const onFile = async (f: File) => {
    if (f.size > 5 * 1024 * 1024) return toast("File is larger than 5 MB", "err");
    setFile(f.name);
    setData(null);
    setMode(null);
    setOnlyProblems(false);
    try {
      const base64 = await readBase64(f);
      parse.mutate(
        { venueId, filename: f.name, base64 },
        {
          onSuccess: (r) => setData(r),
          onError: () => setFile(null),
        },
      );
    } catch {
      setFile(null);
      toast("Couldn't read that file", "err");
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const run = () => {
    if (!data || !effectiveMode || !good.length) return;
    apply.mutate(
      {
        venueId,
        mode: effectiveMode,
        shifts: good.map((r) => ({ userId: r.userId!, date: r.date!, start: r.start!, end: r.end!, breakMins: r.breakMins, station: r.station, notes: r.notes })),
      },
      {
        onSuccess: (r) => {
          toast(
            `Imported ${r.added} shift${r.added === 1 ? "" : "s"}${r.removed ? ` · replaced ${r.removed}` : ""}. They're unpublished — press Publish when you're ready.`,
          );
          if (r.weeks[0]) onDone(r.weeks[0]);
          onClose();
        },
      },
    );
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      eyebrow="Import from Excel / CSV"
      title={`Import shifts · ${venueName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          {data && (
            <Button loading={apply.isPending} disabled={!good.length || !effectiveMode} onClick={run}>
              {!good.length ? "Nothing to import" : needsChoice && !mode ? "Choose Replace or Add" : `Import ${good.length} shift${good.length === 1 ? "" : "s"}`}
            </Button>
          )}
        </>
      }
    >
      <div className="mb-4 flex flex-col gap-3 rounded-[14px] bg-paper-2 p-4 sm:flex-row sm:items-center">
        <div className="flex-1 text-[12.5px] text-mute">
          <span className="font-medium text-ink">1. Download the template</span> for {venueName}. It has this venue's staff and stations as dropdowns. Fill one row per shift — one file can cover several weeks.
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
        accept=".xlsx,.xlsm,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
      />
      {!data ? (
        <button
          disabled={parse.isPending}
          onClick={() => fileRef.current?.click()}
          className="flex w-full flex-col items-center gap-2 rounded-[14px] border-2 border-dashed border-line px-6 py-8 text-[13px] text-mute hover:border-gold hover:text-ink disabled:opacity-60"
        >
          {parse.isPending ? <RefreshCw className="size-6 animate-spin" /> : <FileSpreadsheet className="size-6" />}
          {parse.isPending ? `Checking ${file ?? "file"}…` : (
            <>
              <span className="font-medium text-ink">2. Upload your filled file</span>
              <span className="text-[12px]">.xlsx or .csv · nothing is saved until you confirm</span>
            </>
          )}
        </button>
      ) : (
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <FileSpreadsheet className="size-4 text-mute" />
            <span className="max-w-[220px] truncate text-[13px] font-medium">{file}</span>
            <Pill tone="jade">{data.valid} ready</Pill>
            {data.invalid > 0 && <Pill tone="red">{data.invalid} with problems</Pill>}
            {data.skipped > 0 && <Pill tone="mute">{data.skipped} example row{data.skipped === 1 ? "" : "s"} ignored</Pill>}
            <button className="ml-auto text-[12px] text-mute underline hover:text-ink" onClick={() => fileRef.current?.click()}>
              Upload a different file
            </button>
          </div>

          {!data.headerFound && (
            <div className="mb-3 flex gap-2 rounded-[12px] bg-amber-soft px-3 py-2.5 text-[12.5px] text-ink">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" />
              <span>We couldn't find the header row (Date, Staff name, Start, End…). Columns were read in template order — check the preview carefully, or use the template.</span>
            </div>
          )}
          {data.invalid > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-3 rounded-[12px] bg-cinnabar-soft/40 px-3 py-2.5 text-[12.5px]">
              <XCircle className="size-4 shrink-0 text-cinnabar" />
              <span className="flex-1">Rows with problems will be skipped. Fix them in the file and upload it again, or import the rest now.</span>
              <span className="flex items-center gap-2 text-[12px] text-mute">
                Only show problems
                <Toggle checked={onlyProblems} onChange={setOnlyProblems} />
              </span>
            </div>
          )}

          {data.rows.length > 0 ? (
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
                      {r.errors.map((e) => (
                        <div key={e} className="mt-0.5 flex gap-1 text-cinnabar">
                          <XCircle className="mt-0.5 size-3.5 shrink-0" />
                          {e}
                        </div>
                      ))}
                    </div>
                    {!bad && <CheckCircle2 aria-label="OK" className="size-4 shrink-0 text-jade" />}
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
                        <td className="whitespace-nowrap px-3 py-2">{r.station}</td>
                        <td className="px-3 py-2">
                          {bad ? (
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
                {data.weeks.map((w) => (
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
