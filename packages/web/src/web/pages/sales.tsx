import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarDays, ChevronLeft, ChevronRight, Download, Plus, Upload } from "lucide-react";
import { useSales, useSaveSales } from "@/queries/dashboard";
import { useVenue } from "@/lib/venue";
import { addDays, aud, dayLabel, num, todayISO } from "@/lib/format";
import { salesBounds, type SalesPeriod } from "@/lib/sales-period";
import { toast } from "@/lib/toast";
import { validTakingsDate } from "../../shared/takings";
import { TakingsImport } from "@/components/takings-import";
import { downloadCsv } from "@/lib/csv";
import { Button, Card, CardHeader, Empty, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Reveal, Select, Stat, Tabs } from "@/components/ui/kit";
import { VenueTabs } from "@/components/venue-tabs";

const periods: { value: SalesPeriod; label: string }[] = [{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }, { value: "yearly", label: "Yearly" }];
const sourceNames: Record<string, string> = { nomni: "Nomni POS", manual: "Manual", screenshot: "Screenshot", csv: "CSV", pdf: "PDF" };

export default function Sales() {
  const { venueId, venues, setVenueId } = useVenue();
  const [period, setPeriod] = useState<SalesPeriod>("monthly");
  const [anchor, setAnchor] = useState(todayISO);
  const today = todayISO();
  const { from, to, label } = salesBounds(anchor, period);
  const q = useSales(venueId, from, to);
  const [open, setOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const vName = (id: number) => venues.find((v) => v.id === id)?.shortName ?? "";

  const daily = useMemo(() => {
    const m = new Map<string, { date: string; revenue: number; covers: number }>();
    for (const r of q.data?.rows ?? []) {
      const x = m.get(r.date) ?? { date: r.date, revenue: 0, covers: 0 };
      x.revenue += r.revenue;
      x.covers += r.covers;
      m.set(r.date, x);
    }
    return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [q.data]);
  const total = daily.reduce((a, d) => a + d.revenue, 0);
  const covers = daily.reduce((a, d) => a + d.covers, 0);
  const best = daily.reduce((b, d) => (d.revenue > b.revenue ? d : b), daily[0]);
  const chart = useMemo(() => {
    const values = new Map<string, number>();
    for (const r of daily) {
      const key = period === "yearly" ? `${r.date.slice(0, 7)}-01` : r.date;
      values.set(key, (values.get(key) ?? 0) + r.revenue);
    }
    const chartDays: { date: string; revenue: number | null }[] = [];
    if (period === "yearly") {
      for (let m = 1; m <= 12; m++) {
        const date = `${from.slice(0, 4)}-${String(m).padStart(2, "0")}-01`;
        chartDays.push({ date, revenue: values.get(date) ?? null });
      }
    } else {
      for (let date = from; date <= to; date = addDays(date, 1)) chartDays.push({ date, revenue: values.get(date) ?? null });
    }
    return chartDays;
  }, [daily, period, from, to]);

  return (
    <div>
      <PageHeader
        eyebrow="Overview"
        title="Sales & Revenue"
        subtitle="Review daily takings, covers and average spend by venue."
        actions={
          <>
            <VenueTabs allowAll />
            <Button variant="secondary" disabled={!q.data?.rows.length} icon={<Download className="size-4" />} onClick={() => downloadCsv(`sales-${from}-${to}.csv`, (q.data?.rows ?? []).map((r) => ({ Date: r.date, Venue: vName(r.venueId), "Revenue incl. GST": r.revenue.toFixed(2), Covers: r.covers, Source: r.source })))}>
              Export
            </Button>
            {q.data?.canEdit && venues.length > 0 && <>
              <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => setImporting(true)}>Import takings</Button>
              <Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>
                Enter takings
              </Button>
            </>}
          </>
        }
      />
      <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <Tabs value={period} onChange={setPeriod} items={periods} />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" disabled={from <= "2000-01-01"} aria-label="Previous period" className="px-2" onClick={() => setAnchor(addDays(from, -1))}><ChevronLeft className="size-4" /></Button>
          <div className="flex min-w-0 items-center gap-2">
            <CalendarDays className="hidden size-4 text-mute sm:block" />
            <Input type="date" min="2000-01-01" max={today} className="w-auto" aria-label="Date in selected sales period" value={anchor} onChange={(e) => { if (validTakingsDate(e.target.value) && e.target.value >= "2000-01-01" && e.target.value <= today) setAnchor(e.target.value); }} />
          </div>
          <Button size="sm" variant="secondary" aria-label="Next period" disabled={to >= today} className="px-2" onClick={() => setAnchor(addDays(to, 1))}><ChevronRight className="size-4" /></Button>
          <Button size="sm" variant="ghost" onClick={() => setAnchor(today)}>Today</Button>
        </div>
        <div className="w-full text-[12px] text-mute"><strong className="font-medium text-ink">{label}</strong> · Melbourne</div>
      </Card>
      {q.isLoading && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      {q.data && !daily.length && <Card><Empty icon={<CalendarDays className="size-5" />} title="No takings recorded" body="No daily takings for this venue and period. Choose another date or import a Sales By Day report." /></Card>}
      {q.data && daily.length > 0 && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Reveal i={0}><Stat label="Revenue incl. GST" value={aud(total, 2)} /></Reveal>
            <Reveal i={1}><Stat label="Covers" value={num(covers)} /></Reveal>
            <Reveal i={2}><Stat label="Average spend" value={covers ? aud(total / covers, 2) : "—"} /></Reveal>
            <Reveal i={3}><Stat label="Best day" value={best ? aud(best.revenue, 2) : "—"} sub={best ? dayLabel(best.date) : undefined} /></Reveal>
          </div>
          <Reveal i={4}>
            <Card>
              <CardHeader eyebrow={period === "yearly" ? "By month" : "By day"} title="Takings" />
              <div className="h-[260px] px-2 pb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart} margin={{ left: 8, right: 16 }}>
                    <CartesianGrid stroke="#E0D5C2" strokeDasharray="3 4" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(v: string) => dayLabel(v, period === "yearly" ? { month: "short" } : { day: "numeric", month: "short" })} tick={{ fontSize: 11, fill: "#7A6E62" }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v: number) => Math.abs(v) < 1000 ? aud(v) : `$${num(v / 1000, 1)}k`} tick={{ fontSize: 11, fill: "#7A6E62" }} axisLine={false} tickLine={false} width={44} />
                    <Tooltip formatter={(v) => [aud(Number(v), 2), "Revenue incl. GST"]} labelFormatter={(l) => dayLabel(String(l), period === "yearly" ? { month: "long", year: "numeric" } : undefined)} contentStyle={{ borderRadius: 10, border: "1px solid #E0D5C2", background: "#FFFCF6", fontSize: 12 }} />
                    <Bar dataKey="revenue" fill="var(--venue)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </Reveal>
          <Reveal i={5}>
            <Card className="overflow-hidden">
              <div className="scroll-thin max-h-[480px] overflow-auto">
                <table className="w-full text-[13px]">
                  <thead className="sticky top-0 bg-paper-2 text-left text-[11px] uppercase tracking-wider text-mute">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">Date</th>
                      <th className="px-3 py-2.5 font-semibold">Venue</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Revenue</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Covers</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Avg</th>
                      <th className="px-5 py-2.5 font-semibold">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.rows.map((r) => (
                      <tr key={`${r.venueId}-${r.date}`} className="border-t border-line/70">
                        <td className="px-5 py-2.5">{dayLabel(r.date)}</td>
                        <td className="px-3 py-2.5">{vName(r.venueId)}</td>
                        <td className="tnum px-3 py-2.5 text-right font-medium">{aud(r.revenue, 2)}</td>
                        <td className="tnum px-3 py-2.5 text-right">{r.covers}</td>
                        <td className="tnum px-3 py-2.5 text-right text-mute">{r.covers ? aud(r.revenue / r.covers, 2) : "—"}</td>
                        <td className="px-5 py-2.5">
                          <Pill tone={r.source === "nomni" ? "navy" : r.source === "manual" ? "mute" : "jade"}>{sourceNames[r.source] ?? r.source}</Pill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </Reveal>
        </div>
      )}
      {importing && <TakingsImport venues={venues} initialVenue={venueId} onClose={() => setImporting(false)} onDone={(id, dates, skipped) => {
        setImporting(false);
        setVenueId(id);
        setAnchor(dates[dates.length - 1]);
        if (dates[0] !== dates[dates.length - 1] && period === "daily") setPeriod("monthly");
        toast(`Saved ${dates.length} ${dates.length === 1 ? "day" : "days"} of takings${skipped ? ` · ${skipped} skipped` : ""}`);
      }} />}
      <EntryModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function EntryModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { venues, firstVenueId } = useVenue();
  const save = useSaveSales();
  const [venueId, setVenueId] = useState(firstVenueId);
  const [date, setDate] = useState(addDays(todayISO(), -1));
  const [revenue, setRevenue] = useState("");
  const [covers, setCovers] = useState("");
  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Manual entry"
      title="Enter daily takings"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            loading={save.isPending}
            disabled={!revenue}
            onClick={() => save.mutate({ venueId, date, revenue: Number(revenue), covers: Number(covers || 0) }, { onSuccess: onClose })}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Venue">
          <Select value={venueId} onChange={(e) => setVenueId(Number(e.target.value))}>
            {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </Select>
        </Field>
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Revenue (AUD, inc GST)">
          <Input type="number" min={0} step="0.01" value={revenue} onChange={(e) => setRevenue(e.target.value)} />
        </Field>
        <Field label="Covers">
          <Input type="number" min={0} value={covers} onChange={(e) => setCovers(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
