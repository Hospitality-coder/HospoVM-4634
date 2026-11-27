import { useState } from "react";
import { useSearch } from "wouter";
import { CalendarDays, ChartNoAxesColumnDecreasing, Package, Upload } from "lucide-react";
import { Locked } from "@/components/locked";
import { ProductSalesImport } from "@/components/product-sales-import";
import { Button, Card, Empty, ErrorNote, Field, Input, Loading, PageHeader, Pill, Select, Tabs } from "@/components/ui/kit";
import { VenueTabs } from "@/components/venue-tabs";
import { aud, num, shortDate, todayISO } from "@/lib/format";
import { useCan, useMe } from "@/lib/me";
import { useVenue } from "@/lib/venue";
import { useProductSales, type Period } from "@/queries/product-sales";
import { PRODUCT_GROUPS, PRODUCT_GROUP_LABEL, type ProductGroup } from "../../shared/product-sales";
import Inventory from "./inventory";

const PERIODS: { value: Period; label: string }[] = [{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }];
const groupTone = { food: "jade", drinks: "gold", uncategorised: "mute" } as const;

export default function ProductSalesPage() {
  const can = useCan();
  const { onboardingLocked } = useMe();
  const [tab, setTab] = useState<"products" | "stock">("products");
  const sales = can("sales"), stock = can("inventory");
  if (!sales && !stock) return <Locked reason={onboardingLocked ? "onboarding" : "permission"} />;
  const showSales = sales && (tab === "products" || !stock);
  return <>
    {sales && stock && <Tabs className="mb-5" value={tab} onChange={setTab} items={[
      { value: "products", label: <span className="inline-flex items-center gap-1.5"><ChartNoAxesColumnDecreasing className="size-3.5" /> Top Selling Products</span> },
      { value: "stock", label: <span className="inline-flex items-center gap-1.5"><Package className="size-3.5" /> Stock tools</span> },
    ]} />}
    {showSales ? <ProductRanking /> : <Inventory />}
  </>;
}

function ProductRanking() {
  const { venues, venueId, setVenueId } = useVenue();
  const mayEdit = useCan()("sales", "edit");
  const search = useSearch();
  const [date, setDate] = useState(() => {
    const selected = new URLSearchParams(search).get("date");
    if (selected && /^\d{4}-\d{2}-\d{2}$/.test(selected)) {
      const millis = Date.parse(selected);
      if (Number.isFinite(millis) && new Date(millis).toISOString().slice(0, 10) === selected) return selected;
    }
    return todayISO();
  });
  const [period, setPeriod] = useState<Period>("day");
  const [group, setGroup] = useState<ProductGroup | "">("");
  const [category, setCategory] = useState("");
  const [importing, setImporting] = useState(false);
  const [saved, setSaved] = useState("");
  const ranking = useProductSales(venueId, date, period);
  const data = ranking.data;
  const hasCoverage = !!data?.coverage.length;
  const grouped = (data?.rows ?? []).filter((r) => !group || r.group === group);
  const categories = [...new Set(grouped.map((r) => r.category))].sort((a, b) => a.localeCompare(b));
  const shownCategory = categories.includes(category) ? category : "";
  const rows = grouped.filter((r) => !shownCategory || r.category === shownCategory);
  const totals = rows.reduce((t, r) => ({ qty: t.qty + r.quantityMilli, cents: t.cents + r.totalCents }), { qty: 0, cents: 0 });
  const canImport = mayEdit && venues.length > 0;
  return <>
    <PageHeader eyebrow="Operations · Product sales" title="Top Selling Products" subtitle="See what sold most by quantity, based on imported reports." actions={canImport && <Button onClick={() => { setSaved(""); setImporting(true); }}><Upload className="size-4" /> Import sales</Button>} />
    {saved && <output className="mb-4 block rounded-[10px] border border-line bg-card px-4 py-3 text-[13px] text-jade">{saved}</output>}
    <Card className="mb-5 p-4 sm:p-5">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <VenueTabs allowAll />
        <Tabs value={period} onChange={setPeriod} items={PERIODS} />
        <Field label="Sale date" className="min-w-36"><Input type="date" value={date} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) setDate(e.target.value); }} /></Field>
      </div>
      {data && <div className="mt-4 border-t border-line pt-3 text-[12.5px] text-mute">
        <div className="flex items-center gap-2"><CalendarDays className="size-4 shrink-0" /><span>{shortDate(data.from)}{data.to !== data.from && ` – ${shortDate(data.to)}`} · Melbourne</span></div>
        {hasCoverage ? <details className="mt-2">
          <summary className="cursor-pointer font-medium text-ink">{data.coverage.length} of {(Math.round((Date.parse(data.to) - Date.parse(data.from)) / 86400000) + 1) * (venueId == null ? venues.length : 1)} {venueId == null && venues.length > 1 ? "venue-days" : "days"} imported</summary>
          <p className="mt-2">Only imported dates count towards the ranking. Missing dates aren’t treated as zero sales.</p>
          <ul className="mt-2 grid max-h-40 gap-1 overflow-auto sm:grid-cols-2 lg:grid-cols-3">
            {data.coverage.map((c) => <li key={`${c.venueId}/${c.date}`}>{shortDate(c.date)} · {venues.find((v) => v.id === c.venueId)?.shortName ?? "Venue"}</li>)}
          </ul>
        </details> : <p className="mt-2">No reports imported for this selection. This doesn’t mean zero sales.</p>}
      </div>}
    </Card>
    {ranking.isLoading ? <Loading label="Loading product sales…" /> : ranking.isError ? <ErrorNote error={ranking.error} /> : !hasCoverage ? <Card><Empty icon={<ChartNoAxesColumnDecreasing className="size-6" />} title="No product sales imported" body="Select another date or import an itemised report for this venue." /></Card> : <Card>
      <div className="flex flex-wrap items-end gap-3 border-b border-line p-4 sm:p-5">
        <Field label="Product group"><Select value={group} onChange={(e) => { setGroup(e.target.value as ProductGroup | ""); setCategory(""); }}><option value="">All groups</option>{PRODUCT_GROUPS.map((g) => <option key={g} value={g}>{PRODUCT_GROUP_LABEL[g]}</option>)}</Select></Field>
        <Field label="Menu category" className="min-w-40 basis-44"><Select value={shownCategory} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <div className="text-[12px] text-mute sm:ml-auto sm:text-right">View totals <div data-testid="product-totals" className="font-semibold tabular-nums text-ink">{num(totals.qty / 1000, 3)} sold · {aud(totals.cents / 100, 2)} incl. GST</div></div>
      </div>
      {rows.length ? <table className="w-full table-fixed text-[12.5px] sm:text-[13px]">
        <thead className="bg-paper-2/80 text-left text-[11px] font-semibold text-mute">
          <tr><th className="w-9 py-3 pl-3 sm:w-[60px] sm:pl-5"><span className="sm:hidden" aria-hidden="true">#</span><span className="sr-only sm:not-sr-only">Rank</span></th><th className="py-3 pl-2">Product</th><th className="hidden w-[20%] px-2 md:table-cell">Menu category</th><th className="hidden w-[17%] px-2 md:table-cell">Group</th><th aria-sort="descending" className="w-[18%] py-3 pr-2 text-right sm:w-[12%]">Qty sold</th><th className="w-[29%] py-3 pr-3 text-right sm:w-[19%] sm:pr-5">Total incl. GST</th></tr>
        </thead>
        <tbody>{rows.map((r, i) => <tr className="border-t border-line" key={JSON.stringify([r.group, r.category, r.name])}>
          <td className="py-3 pl-3 tabular-nums text-mute sm:pl-5">{i + 1}</td>
          <th scope="row" className="break-words py-3 pl-2 text-left font-semibold">{r.name}<div className="mt-1 text-[11px] font-normal text-mute md:hidden">{r.category === PRODUCT_GROUP_LABEL[r.group] ? r.category : `${r.category} · ${PRODUCT_GROUP_LABEL[r.group]}`}</div></th>
          <td className="hidden break-words px-2 text-mute md:table-cell">{r.category}</td><td className="hidden px-2 md:table-cell"><Pill tone={groupTone[r.group]}>{PRODUCT_GROUP_LABEL[r.group]}</Pill></td>
          <td className="pr-2 text-right font-semibold tabular-nums">{num(r.quantityMilli / 1000, 3)}</td><td className="break-words pr-3 text-right tabular-nums sm:pr-5">{aud(r.totalCents / 100, 2)}</td>
        </tr>)}</tbody>
      </table> : <Empty title="No products in this filter" body="Try selecting another group or category." />}
    </Card>}
    {importing && <ProductSalesImport venues={venues} initialVenue={venueId ?? (venues.length === 1 ? venues[0].id : null)} onClose={() => setImporting(false)} onDone={(id, dates, count) => {
      setVenueId(id); setDate(dates[dates.length - 1]); setPeriod(dates.length === 1 ? "day" : "month"); setGroup(""); setCategory(""); setImporting(false);
      setSaved(`Imported ${num(count)} product lines across ${dates.length} ${dates.length === 1 ? "sale date" : "sale dates"}. Showing the latest imported ${dates.length === 1 ? "day" : "month"}.`);
    }} />}
  </>;
}
