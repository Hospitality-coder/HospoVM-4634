import { useMemo, useRef, useState } from "react";
import { ArrowDownToLine, ArrowRightLeft, ClipboardCheck, Download, PackagePlus, Plus, Search, Trash2, Truck, Upload, AlertTriangle, Boxes, Pencil } from "lucide-react";
import {
  useInventory, useMovements, useSuppliers, useMoveStock, useCountStock, useSetPar, useSaveItem, useArchiveItem, useSaveSupplier, useImportRows,
} from "@/queries/inventory";
import { useVenue } from "@/lib/venue";
import { aud, num, dateTime, timeAgo } from "@/lib/format";
import { downloadCsv, parseCsv } from "@/lib/csv";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Button, Card, Empty, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Reveal, Select, Stat, Tabs, Textarea } from "@/components/ui/kit";
import { VenueTabs } from "@/components/venue-tabs";

type Inv = NonNullable<ReturnType<typeof useInventory>["data"]>;
type Item = Inv["items"][number];
type MoveType = "receive" | "waste" | "transfer";

export default function Inventory() {
  const { firstVenueId, venue, venues } = useVenue();
  const venueId = firstVenueId;
  const q = useInventory(venueId);
  const [tab, setTab] = useState<"stock" | "movements" | "suppliers">("stock");
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("all");
  const [onlyLow, setOnlyLow] = useState(false);
  const [counting, setCounting] = useState(false);
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [move, setMove] = useState<{ item: Item; type: MoveType } | null>(null);
  const [editItem, setEditItem] = useState<Item | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const countM = useCountStock();

  const cats = useMemo(() => [...new Set((q.data?.items ?? []).map((i) => i.category))], [q.data]);
  const items = useMemo(
    () =>
      (q.data?.items ?? []).filter(
        (i) => (cat === "all" || i.category === cat) && (!onlyLow || i.status !== "ok") && (!search || `${i.name} ${i.sku ?? ""} ${i.supplier ?? ""}`.toLowerCase().includes(search.toLowerCase())),
      ),
    [q.data, cat, onlyLow, search],
  );
  const showCost = q.data?.totals.value != null;
  const venueName = venue?.shortName ?? venues.find((v) => v.id === venueId)?.shortName ?? "venue";

  const exportCsv = () =>
    downloadCsv(
      `stock-${venueName.toLowerCase().replace(/\s+/g, "-")}.csv`,
      (q.data?.items ?? []).map((i) => ({ name: i.name, category: i.category, unit: i.unit, sku: i.sku ?? "", supplier: i.supplier ?? "", onHand: i.onHand, par: i.par, ...(showCost ? { unitCost: i.unitCost, value: i.value?.toFixed(2) } : {}) })),
    );

  const saveCount = () => {
    const list = Object.entries(counts)
      .filter(([, v]) => v !== "")
      .map(([k, v]) => ({ itemId: Number(k), onHand: Number(v) }));
    if (!list.length) return setCounting(false);
    countM.mutate({ venueId, counts: list }, { onSuccess: () => { setCounting(false); setCounts({}); } });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Inventory"
        subtitle={`Stock on hand, par levels and movements · ${venueName}`}
        actions={<VenueTabs />}
      />
      {q.isLoading && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      {q.data && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Reveal i={0}><Stat label="Items tracked" value={num(q.data.totals.items)} icon={<Boxes className="size-4" />} /></Reveal>
            <Reveal i={1}><Stat label="Below par" value={q.data.totals.low} tone={q.data.totals.low ? "down" : "flat"} sub={q.data.totals.low ? "Reorder needed" : "All stocked"} icon={<AlertTriangle className="size-4" />} /></Reveal>
            {showCost && <Reveal i={2}><Stat label="Stock value" value={aud(q.data.totals.value ?? 0)} sub="At unit cost" icon={<ArrowDownToLine className="size-4" />} /></Reveal>}
          </div>
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Tabs value={tab} onChange={setTab} items={[{ value: "stock", label: "Stock" }, { value: "movements", label: "Movements" }, { value: "suppliers", label: "Suppliers" }]} />
            {tab === "stock" && (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" icon={<Download className="size-3.5" />} onClick={exportCsv}>Export CSV</Button>
                {q.data.canEdit && (
                  <>
                    <Button variant="secondary" size="sm" icon={<Upload className="size-3.5" />} onClick={() => setImporting(true)}>Import</Button>
                    {counting ? (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => { setCounting(false); setCounts({}); }}>Cancel</Button>
                        <Button variant="jade" size="sm" loading={countM.isPending} onClick={saveCount}>Save count</Button>
                      </>
                    ) : (
                      <Button variant="secondary" size="sm" icon={<ClipboardCheck className="size-3.5" />} onClick={() => setCounting(true)}>Stocktake</Button>
                    )}
                    <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setEditItem("new")}>Add item</Button>
                  </>
                )}
              </div>
            )}
          </div>

          {tab === "stock" && (
            <>
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
                  <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search stock" className="pl-9" />
                </div>
                <Select value={cat} onChange={(e) => setCat(e.target.value)} className="sm:w-48">
                  <option value="all">All categories</option>
                  {cats.map((c) => <option key={c}>{c}</option>)}
                </Select>
                <label className="flex items-center gap-2 text-[12.5px] text-mute">
                  <input type="checkbox" aria-label="Below par only" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} className="accent-[var(--cinnabar)]" /> Below par only
                </label>
              </div>
              {counting && <p className="mb-3 rounded-[10px] bg-gold-soft px-3 py-2 text-[12.5px] text-[#7d5f26]">Stocktake mode — enter the counted quantity for each item. Leave blank to skip.</p>}
              <Card className="overflow-x-auto scroll-thin">
                <table className="w-full min-w-[760px] text-[13px]">
                  <thead>
                    <tr className="border-b border-line text-left text-[11.5px] tracking-wide text-mute uppercase">
                      <th className="px-4 py-3 font-medium">Item</th>
                      <th className="px-3 py-3 font-medium">Supplier</th>
                      <th className="px-3 py-3 text-right font-medium">On hand</th>
                      <th className="px-3 py-3 text-right font-medium">Par</th>
                      {showCost && <th className="px-3 py-3 text-right font-medium">Value</th>}
                      <th className="px-3 py-3 font-medium">Status</th>
                      <th className="px-3 py-3"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.id} className="border-b border-line/60 last:border-0 hover:bg-paper-2/40">
                        <td className="px-4 py-2.5">
                          <div className="font-medium">{i.name}</div>
                          <div className="text-[11.5px] text-mute">{i.category}{i.sku ? ` · ${i.sku}` : ""}</div>
                        </td>
                        <td className="px-3 py-2.5 text-mute">{i.supplier ?? "—"}</td>
                        <td className="tnum px-3 py-2.5 text-right">
                          {counting ? (
                            <Input type="number" min={0} step="any" value={counts[i.id] ?? ""} placeholder={String(i.onHand)} onChange={(e) => setCounts({ ...counts, [i.id]: e.target.value })} className="ml-auto h-8 w-24 text-right" />
                          ) : (
                            <span className="font-medium">{num(i.onHand)} <span className="text-mute">{i.unit}</span></span>
                          )}
                        </td>
                        <td className="tnum px-3 py-2.5 text-right">{q.data.canEdit ? <ParInput item={i} venueId={venueId} /> : num(i.par)}</td>
                        {showCost && <td className="tnum px-3 py-2.5 text-right">{aud(i.value ?? 0)}</td>}
                        <td className="px-3 py-2.5"><Pill tone={i.status === "critical" ? "red" : i.status === "low" ? "amber" : "jade"}>{i.status === "ok" ? "OK" : i.status}</Pill></td>
                        <td className="px-3 py-2.5">
                          {q.data.canEdit && !counting && (
                            <div className="flex justify-end gap-0.5">
                              <IconBtn title="Receive" onClick={() => setMove({ item: i, type: "receive" })}><Truck className="size-3.5" /></IconBtn>
                              <IconBtn title="Waste" onClick={() => setMove({ item: i, type: "waste" })}><Trash2 className="size-3.5" /></IconBtn>
                              {venues.length > 1 && <IconBtn title="Transfer" onClick={() => setMove({ item: i, type: "transfer" })}><ArrowRightLeft className="size-3.5" /></IconBtn>}
                              <IconBtn title="Edit" onClick={() => setEditItem(i)}><Pencil className="size-3.5" /></IconBtn>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {items.length === 0 && <Empty title="No items" body="Nothing matches these filters." />}
              </Card>
            </>
          )}
          {tab === "movements" && <Movements venueId={venueId} />}
          {tab === "suppliers" && <Suppliers canEdit={q.data.canEdit} />}
        </>
      )}
      {move && <MoveModal {...move} venueId={venueId} onClose={() => setMove(null)} />}
      {editItem && <ItemModal item={editItem === "new" ? null : editItem} canEditCost={!!q.data?.canEditCost} onClose={() => setEditItem(null)} />}
      {importing && <ImportModal venueId={venueId} venueName={venueName} onClose={() => setImporting(false)} />}
    </div>
  );
}

function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button title={title} aria-label={title} onClick={onClick} className="grid size-7 place-items-center rounded-md text-mute hover:bg-paper-2 hover:text-ink">
      {children}
    </button>
  );
}

function ParInput({ item, venueId }: { item: Item; venueId: number }) {
  const setPar = useSetPar();
  const [v, setV] = useState(String(item.par));
  return (
    <input
      aria-label="Par level"
      type="number"
      min={0}
      value={v}
      disabled={setPar.isPending}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => Number(v) !== item.par && v !== "" && setPar.mutate({ venueId, itemId: item.id, par: Number(v) })}
      className={cn("tnum w-16 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-right hover:border-line focus:border-gold focus:bg-white focus:outline-none", setPar.isPending && "opacity-50")}
    />
  );
}

function MoveModal({ item, type, venueId, onClose }: { item: Item; type: MoveType; venueId: number; onClose: () => void }) {
  const { venues } = useVenue();
  const m = useMoveStock();
  const others = venues.filter((v) => v.id !== venueId);
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [to, setTo] = useState(others[0]?.id ?? 0);
  const label = type === "receive" ? "Receive delivery" : type === "waste" ? "Record waste" : "Transfer stock";
  return (
    <Modal
      open
      onClose={onClose}
      eyebrow={label}
      title={item.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant={type === "waste" ? "danger" : "primary"}
            loading={m.isPending}
            disabled={!(Number(qty) > 0)}
            onClick={() => m.mutate({ type, itemId: item.id, venueId, qty: Number(qty), toVenueId: type === "transfer" ? to : undefined, note: note || null }, { onSuccess: onClose })}
          >
            {label}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <p className="text-[12.5px] text-mute">Currently {num(item.onHand)} {item.unit} on hand · par {num(item.par)}</p>
        <Field label={`Quantity (${item.unit})`}><Input type="number" min={0} step="any" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        {type === "transfer" && (
          <Field label="To venue">
            <Select value={to} onChange={(e) => setTo(Number(e.target.value))}>
              {others.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Note"><Textarea value={note} onChange={(e) => setNote(e.target.value)} className="min-h-[60px]" placeholder={type === "waste" ? "e.g. dropped tray, past use-by" : "Invoice # or reason"} /></Field>
      </div>
    </Modal>
  );
}

function ItemModal({ item, canEditCost, onClose }: { item: Item | null; canEditCost: boolean; onClose: () => void }) {
  const sups = useSuppliers();
  const save = useSaveItem();
  const archive = useArchiveItem();
  const [f, setF] = useState({ name: item?.name ?? "", category: item?.category ?? "Dry goods", unit: item?.unit ?? "kg", sku: item?.sku ?? "", supplierId: item?.supplierId ?? 0, unitCost: item?.unitCost != null ? String(item.unitCost) : "" });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  return (
    <Modal
      open
      onClose={onClose}
      eyebrow="Inventory"
      title={item ? "Edit item" : "New item"}
      footer={
        <>
          {item && <Button variant="danger" className="mr-auto" loading={archive.isPending} onClick={() => archive.mutate({ id: item.id }, { onSuccess: onClose })}>Archive</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            loading={save.isPending}
            disabled={!f.name || !f.category || !f.unit}
            onClick={() => save.mutate({ id: item?.id, name: f.name, category: f.category, unit: f.unit, sku: f.sku || null, supplierId: f.supplierId || null, unitCost: canEditCost && f.unitCost !== "" ? Number(f.unitCost) : null }, { onSuccess: onClose })}
          >
            Save item
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Name"><Input value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category"><Input value={f.category} onChange={(e) => set("category", e.target.value)} list="inv-cats" /></Field>
          <Field label="Unit"><Input value={f.unit} onChange={(e) => set("unit", e.target.value)} placeholder="kg, ctn, each" /></Field>
          <Field label="SKU"><Input value={f.sku} onChange={(e) => set("sku", e.target.value)} /></Field>
          <Field label="Supplier">
            <Select value={f.supplierId} onChange={(e) => set("supplierId", Number(e.target.value))}>
              <option value={0}>None</option>
              {(sups.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
        </div>
        {canEditCost && <Field label="Unit cost (AUD, ex GST)"><Input type="number" min={0} step="0.01" value={f.unitCost} onChange={(e) => set("unitCost", e.target.value)} /></Field>}
        <datalist id="inv-cats">{["Dry goods", "Produce", "Meat & seafood", "Dairy", "Frozen", "Beverages", "Tea", "Packaging", "Cleaning"].map((c) => <option key={c} value={c}>{c}</option>)}</datalist>
      </div>
    </Modal>
  );
}

function ImportModal({ venueId, venueName, onClose }: { venueId: number; venueName: string; onClose: () => void }) {
  const imp = useImportRows();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<{ name: string; category: string; unit: string; onHand?: number; par?: number; unitCost?: number }[]>([]);
  const n = (v?: string) => (v == null || v === "" || isNaN(Number(v)) ? undefined : Number(v));
  const onFile = async (f: File) => {
    const parsed = parseCsv(await f.text());
    const mapped = parsed
      .map((r) => ({ name: r.name ?? r.item ?? "", category: r.category ?? "General", unit: r.unit ?? "each", onHand: n(r.onhand ?? r["on hand"] ?? r.qty), par: n(r.par), unitCost: n(r.unitcost ?? r["unit cost"] ?? r.cost) }))
      .filter((r) => r.name);
    if (!mapped.length) toast("No rows found — check the header row has a 'name' column", "err");
    setRows(mapped);
  };
  return (
    <Modal
      open
      wide
      onClose={onClose}
      eyebrow="Import from Excel / CSV"
      title={`Import stock · ${venueName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            loading={imp.isPending}
            disabled={!rows.length}
            onClick={() => imp.mutate({ venueId, rows }, { onSuccess: (r) => { toast(`Imported — ${r.created} new, ${r.updated} updated`); onClose(); } })}
          >
            Import {rows.length || ""} rows
          </Button>
        </>
      }
    >
      <p className="mb-3 text-[12.5px] text-mute">
        Save your Excel sheet as CSV. Columns: <code className="rounded bg-paper-2 px-1">name, category, unit, onHand, par, unitCost</code>. Existing items are matched by name.
      </p>
      <input ref={fileRef} aria-label="CSV file" type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      <button onClick={() => fileRef.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-[14px] border-2 border-dashed border-line px-6 py-8 text-[13px] text-mute hover:border-gold hover:text-ink">
        <PackagePlus className="size-6" /> Choose a CSV file
      </button>
      <button
        className="mt-2 text-[12px] text-mute underline hover:text-ink"
        onClick={() => downloadCsv("stock-template.csv", [{ name: "Jasmine tea (loose)", category: "Tea", unit: "kg", onHand: 4, par: 6, unitCost: 38.5 }])}
      >
        Download a template
      </button>
      {rows.length > 0 && (
        <div className="mt-4 max-h-64 overflow-auto rounded-[10px] border border-line scroll-thin">
          <table className="w-full text-[12px]">
            <thead><tr className="bg-paper-2 text-left">{["Name", "Category", "Unit", "On hand", "Par", "Cost"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {rows.slice(0, 50).map((r, i) => (
                <tr key={i} className="border-t border-line/60">
                  <td className="px-3 py-1.5">{r.name}</td><td className="px-3 py-1.5">{r.category}</td><td className="px-3 py-1.5">{r.unit}</td>
                  <td className="px-3 py-1.5">{r.onHand ?? "—"}</td><td className="px-3 py-1.5">{r.par ?? "—"}</td><td className="px-3 py-1.5">{r.unitCost ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

function Movements({ venueId }: { venueId: number }) {
  const q = useMovements(venueId);
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorNote error={q.error} />;
  if (!q.data?.length) return <Card><Empty title="No movements yet" /></Card>;
  const tone = (t: string) => (t === "receive" || t === "transfer_in" ? "jade" : t === "waste" ? "red" : t === "count" ? "gold" : "navy");
  return (
    <Card className="divide-y divide-line/70">
      {q.data.map((m) => (
        <div key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px] sm:flex-nowrap">
          <Pill tone={tone(m.type)}>{m.type.replace("_", " ")}</Pill>
          <div className="min-w-0 flex-1">
            <div className="font-medium">{m.item}</div>
            <div className="truncate text-[11.5px] text-mute">{m.note ?? ""}{m.by ? ` · ${m.by}` : ""}</div>
          </div>
          <div className={cn("tnum font-medium", m.qty < 0 ? "text-cinnabar" : "text-jade")}>{m.qty > 0 ? "+" : ""}{num(m.qty)} {m.unit}</div>
          {m.value != null && <div className="tnum w-20 text-right text-mute">{aud(m.value)}</div>}
          <div className="w-24 text-right text-[11.5px] text-mute" title={dateTime(m.createdAt)}>{timeAgo(m.createdAt)}</div>
        </div>
      ))}
    </Card>
  );
}

function Suppliers({ canEdit }: { canEdit: boolean }) {
  const q = useSuppliers();
  const save = useSaveSupplier();
  const [edit, setEdit] = useState<{ id?: number; name: string; contact: string; email: string; phone: string; leadDays: number } | null>(null);
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorNote error={q.error} />;
  return (
    <>
      {canEdit && <div className="mb-3 flex justify-end"><Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setEdit({ name: "", contact: "", email: "", phone: "", leadDays: 2 })}>Add supplier</Button></div>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {(q.data ?? []).map((s, i) => (
          <Reveal key={s.id} i={i}>
            <Card className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-display text-[19px] font-semibold">{s.name}</div>
                  <div className="text-[12px] text-mute">{s.contact ?? "—"}</div>
                </div>
                {canEdit && <IconBtn title="Edit" onClick={() => setEdit({ id: s.id, name: s.name, contact: s.contact ?? "", email: s.email ?? "", phone: s.phone ?? "", leadDays: s.leadDays })}><Pencil className="size-3.5" /></IconBtn>}
              </div>
              <div className="mt-3 space-y-0.5 text-[12px] text-mute">
                {s.email && <div>{s.email}</div>}
                {s.phone && <div>{s.phone}</div>}
              </div>
              <div className="mt-3 flex gap-1.5"><Pill tone="gold">{s.items} items</Pill><Pill>{s.leadDays}-day lead</Pill></div>
            </Card>
          </Reveal>
        ))}
      </div>
      {edit && (
        <Modal
          open
          onClose={() => setEdit(null)}
          eyebrow="Supplier"
          title={edit.id ? "Edit supplier" : "New supplier"}
          footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button loading={save.isPending} disabled={!edit.name} onClick={() => save.mutate(edit, { onSuccess: () => setEdit(null) })}>Save</Button></>}
        >
          <div className="grid gap-3">
            <Field label="Name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Contact"><Input value={edit.contact} onChange={(e) => setEdit({ ...edit, contact: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Email"><Input value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
              <Field label="Phone"><Input value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            </div>
            <Field label="Lead time (days)"><Input type="number" min={0} value={edit.leadDays} onChange={(e) => setEdit({ ...edit, leadDays: Number(e.target.value) })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
