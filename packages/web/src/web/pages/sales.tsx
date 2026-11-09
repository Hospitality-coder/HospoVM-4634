import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, Plus } from "lucide-react";
import { useSales, useSaveSales } from "@/queries/dashboard";
import { useVenue } from "@/lib/venue";
import { addDays, aud, dayLabel, num, todayISO } from "@/lib/format";
import { downloadCsv } from "@/lib/csv";
import { Button, Card, CardHeader, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Reveal, Select, Stat } from "@/components/ui/kit";
import { VenueTabs } from "@/components/venue-tabs";

export default function Sales() {
  const { venueId, venues } = useVenue();
  const [range, setRange] = useState(30);
  const to = todayISO();
  const from = addDays(to, -(range - 1));
  const q = useSales(venueId, from, to);
  const [open, setOpen] = useState(false);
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
  const best = daily.reduce((b, d) => (d.revenue > (b?.revenue ?? 0) ? d : b), daily[0]);

  return (
    <div>
      <PageHeader
        eyebrow="Overview"
        title="Sales & Revenue"
        subtitle="Daily takings by venue. Nomni POS sync lands here; manual entries override."
        actions={
          <>
            <VenueTabs allowAll />
            <Select value={range} onChange={(e) => setRange(Number(e.target.value))} className="w-32">
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={60}>60 days</option>
            </Select>
            <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => downloadCsv(`sales-${from}-${to}.csv`, (q.data?.rows ?? []).map((r) => ({ date: r.date, venue: vName(r.venueId), revenue: r.revenue, covers: r.covers, source: r.source })))}>
              Export
            </Button>
            {q.data?.canEdit && (
              <Button icon={<Plus className="size-4" />} onClick={() => setOpen(true)}>
                Enter takings
              </Button>
            )}
          </>
        }
      />
      {q.isLoading && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      {q.data && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Reveal i={0}><Stat label={`Revenue · ${range} days`} value={aud(total)} /></Reveal>
            <Reveal i={1}><Stat label="Covers" value={num(covers)} /></Reveal>
            <Reveal i={2}><Stat label="Average spend" value={aud(covers ? total / covers : 0, 2)} /></Reveal>
            <Reveal i={3}><Stat label="Best day" value={best ? aud(best.revenue) : "—"} sub={best ? dayLabel(best.date) : undefined} /></Reveal>
          </div>
          <Reveal i={4}>
            <Card>
              <CardHeader eyebrow="Daily" title="Takings" />
              <div className="h-[260px] px-2 pb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={daily} margin={{ left: 8, right: 16 }}>
                    <CartesianGrid stroke="#E0D5C2" strokeDasharray="3 4" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(v: string) => dayLabel(v, { day: "numeric", month: "short" })} tick={{ fontSize: 11, fill: "#7A6E62" }} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`} tick={{ fontSize: 11, fill: "#7A6E62" }} axisLine={false} tickLine={false} width={44} />
                    <Tooltip formatter={(v) => aud(Number(v))} labelFormatter={(l) => dayLabel(String(l))} contentStyle={{ borderRadius: 10, border: "1px solid #E0D5C2", background: "#FFFCF6", fontSize: 12 }} />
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
                        <td className="tnum px-3 py-2.5 text-right font-medium">{aud(r.revenue)}</td>
                        <td className="tnum px-3 py-2.5 text-right">{r.covers}</td>
                        <td className="tnum px-3 py-2.5 text-right text-mute">{aud(r.covers ? r.revenue / r.covers : 0, 2)}</td>
                        <td className="px-5 py-2.5">
                          <Pill tone={r.source === "nomni" ? "navy" : "mute"}>{r.source}</Pill>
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
