import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, MapPin, Phone, Plus, Trash2, Users } from "lucide-react";
import { useEvents, useSaveEvent, useRemoveEvent } from "@/queries/hub";
import { useVenue } from "@/lib/venue";
import { useCan } from "@/lib/me";
import { addDays, aud, dayLabel, todayISO, weekStart } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button, Card, Empty, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Reveal, Select, Tabs, Textarea } from "@/components/ui/kit";
import { VenueTabs } from "@/components/venue-tabs";

type Ev = NonNullable<ReturnType<typeof useEvents>["data"]>["items"][number];
const TYPE_TONE = { function: "red", event: "gold", private: "navy" } as const;
const TYPE_LABEL = { function: "Function", event: "Event", private: "Private dining" } as const;

function monthStart(d: string) {
  return d.slice(0, 8) + "01";
}
function shiftMonth(d: string, n: number) {
  const [y, m] = d.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return t.toISOString().slice(0, 10);
}

export default function Events() {
  const { venueId, venues } = useVenue();
  const [month, setMonth] = useState(monthStart(todayISO()));
  const [view, setView] = useState<"month" | "list">(() => (window.innerWidth < 768 ? "list" : "month"));
  const gridStart = weekStart(month);
  const gridEnd = addDays(gridStart, 41);
  const q = useEvents(venueId, gridStart, gridEnd);
  const [editing, setEditing] = useState<Ev | { date: string } | null>(null);
  const today = todayISO();

  const byDay = useMemo(() => {
    const m = new Map<string, Ev[]>();
    (q.data?.items ?? []).forEach((e) => m.set(e.date, [...(m.get(e.date) ?? []), e]));
    return m;
  }, [q.data]);
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const monthItems = (q.data?.items ?? []).filter((e) => e.date.slice(0, 7) === month.slice(0, 7));
  const vName = (id: number) => venues.find((v) => v.id === id)?.shortName ?? "";
  const vBrand = (id: number) => venues.find((v) => v.id === id)?.brand;

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Events & Functions"
        subtitle="Functions, private dining and venue events across the group."
        actions={
          <>
            <VenueTabs allowAll />
            {q.data?.canEdit && <Button icon={<Plus className="size-4" />} onClick={() => setEditing({ date: today })}>New event</Button>}
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" icon={<ChevronLeft className="size-4" />} onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month" />
          <div className="font-display min-w-[170px] text-center text-[24px] font-semibold">{dayLabel(month, { month: "long", year: "numeric" })}</div>
          <Button size="sm" variant="secondary" icon={<ChevronRight className="size-4" />} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month" />
          <Button size="sm" variant="ghost" onClick={() => setMonth(monthStart(today))}>Today</Button>
        </div>
        <Tabs value={view} onChange={setView} items={[{ value: "month", label: "Calendar" }, { value: "list", label: "Agenda" }]} />
      </div>
      {q.isLoading && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      {q.data && view === "month" && (
        <Reveal>
          <Card className="overflow-hidden">
            <div className="grid grid-cols-7 border-b border-line bg-paper-2/50 text-[11px] font-medium tracking-wide text-mute uppercase">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {days.map((d) => {
                const inMonth = d.slice(0, 7) === month.slice(0, 7);
                const list = byDay.get(d) ?? [];
                return (
                  <div
                    key={d}
                    onDoubleClick={() => q.data.canEdit && setEditing({ date: d })}
                    className={cn("min-h-[104px] border-r border-b border-line/70 p-1.5 [&:nth-child(7n)]:border-r-0", !inMonth && "bg-paper/60")}
                  >
                    <div className={cn("mb-1 inline-grid size-6 place-items-center rounded-full text-[11.5px]", d === today ? "bg-cinnabar font-semibold text-white" : inMonth ? "text-ink" : "text-mute/50")}>
                      {Number(d.slice(8))}
                    </div>
                    <div className="space-y-1">
                      {list.slice(0, 3).map((e) => (
                        <button
                          key={e.id}
                          onClick={() => setEditing(e)}
                          className="block w-full truncate rounded-[6px] px-1.5 py-1 text-left text-[11px] font-medium text-white"
                          style={{ background: vBrand(e.venueId) === "davids" ? "var(--navy)" : e.type === "event" ? "var(--gold)" : "var(--cinnabar)" }}
                          title={`${e.start} ${e.title}`}
                        >
                          {e.start} {e.title}
                        </button>
                      ))}
                      {list.length > 3 && <div className="px-1 text-[10.5px] text-mute">+{list.length - 3} more</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </Reveal>
      )}
      {q.data && view === "list" && (
        monthItems.length === 0 ? (
          <Card><Empty icon={<CalendarDays className="size-5" />} title="Nothing booked this month" /></Card>
        ) : (
          <div className="space-y-3">
            {monthItems.map((e, i) => (
              <Reveal key={e.id} i={i}>
                <button onClick={() => setEditing(e)} className="block w-full text-left">
                  <Card className="flex gap-4 p-4 transition hover:border-gold/60">
                    <div className={cn("w-14 shrink-0 rounded-[10px] py-2 text-center", e.date === today ? "bg-cinnabar text-white" : "bg-paper-2")}>
                      <div className="text-[10.5px] uppercase opacity-80">{dayLabel(e.date, { weekday: "short" })}</div>
                      <div className="font-display text-[24px] leading-none font-semibold">{Number(e.date.slice(8))}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        <Pill tone={TYPE_TONE[e.type as keyof typeof TYPE_TONE] ?? "mute"}>{TYPE_LABEL[e.type as keyof typeof TYPE_LABEL] ?? e.type}</Pill>
                        <Pill tone={vBrand(e.venueId) === "davids" ? "navy" : "mute"}>{vName(e.venueId)}</Pill>
                      </div>
                      <div className="text-[14.5px] font-semibold">{e.title}</div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[12px] text-mute">
                        <span className="flex items-center gap-1"><Clock className="size-3.5" /> {e.start}–{e.end}</span>
                        <span className="flex items-center gap-1"><Users className="size-3.5" /> {e.guests} guests</span>
                        {e.area && <span className="flex items-center gap-1"><MapPin className="size-3.5" /> {e.area}</span>}
                        {e.contactName && <span className="flex items-center gap-1"><Phone className="size-3.5" /> {e.contactName}</span>}
                      </div>
                    </div>
                    {e.value != null && <div className="tnum shrink-0 text-[13px] font-medium">{aud(e.value)}</div>}
                  </Card>
                </button>
              </Reveal>
            ))}
          </div>
        )
      )}
      {editing && <EventModal ev={"id" in editing ? editing : null} date={editing.date} canEdit={!!q.data?.canEdit} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EventModal({ ev, date, canEdit, onClose }: { ev: Ev | null; date: string; canEdit: boolean; onClose: () => void }) {
  const { venues, firstVenueId } = useVenue();
  const can = useCan();
  const money = can("sales", "view");
  const save = useSaveEvent();
  const del = useRemoveEvent();
  const [f, setF] = useState({
    venueId: ev?.venueId ?? firstVenueId,
    title: ev?.title ?? "",
    type: (ev?.type ?? "function") as "function" | "event" | "private",
    date: ev?.date ?? date,
    start: ev?.start ?? "18:00",
    end: ev?.end ?? "22:00",
    guests: ev?.guests ?? 20,
    area: ev?.area ?? "",
    notes: ev?.notes ?? "",
    contactName: ev?.contactName ?? "",
    contactPhone: ev?.contactPhone ?? "",
    value: ev?.value != null ? String(ev.value) : "",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  if (!canEdit && ev) {
    return (
      <Modal open onClose={onClose} eyebrow={TYPE_LABEL[ev.type as keyof typeof TYPE_LABEL] ?? ev.type} title={ev.title}>
        <div className="space-y-2 text-[13px]">
          <div className="flex items-center gap-2"><CalendarDays className="size-4 text-mute" /> {dayLabel(ev.date, { weekday: "long", day: "numeric", month: "long" })}</div>
          <div className="flex items-center gap-2"><Clock className="size-4 text-mute" /> {ev.start}–{ev.end}</div>
          <div className="flex items-center gap-2"><Users className="size-4 text-mute" /> {ev.guests} guests</div>
          {ev.area && <div className="flex items-center gap-2"><MapPin className="size-4 text-mute" /> {ev.area}</div>}
          {ev.notes && <p className="mt-3 rounded-[10px] bg-paper-2 p-3 whitespace-pre-wrap">{ev.notes}</p>}
        </div>
      </Modal>
    );
  }
  return (
    <Modal
      open
      wide
      onClose={onClose}
      eyebrow="Events"
      title={ev ? "Edit event" : "New event"}
      footer={
        <>
          {ev && <Button variant="danger" className="mr-auto" icon={<Trash2 className="size-4" />} loading={del.isPending} onClick={() => del.mutate({ id: ev.id }, { onSuccess: onClose })}>Delete</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            loading={save.isPending}
            disabled={!f.title || !f.date}
            onClick={() =>
              save.mutate(
                { id: ev?.id, ...f, area: f.area || null, notes: f.notes || null, contactName: f.contactName || null, contactPhone: f.contactPhone || null, value: f.value === "" ? null : Number(f.value) },
                { onSuccess: onClose },
              )
            }
          >
            Save event
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2"><Input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Lunar New Year banquet" /></Field>
        <Field label="Venue">
          <Select value={f.venueId} onChange={(e) => set("venueId", Number(e.target.value))}>
            {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </Select>
        </Field>
        <Field label="Type">
          <Select value={f.type} onChange={(e) => set("type", e.target.value as typeof f.type)}>
            {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Date"><Input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start"><Input type="time" value={f.start} onChange={(e) => set("start", e.target.value)} /></Field>
          <Field label="End"><Input type="time" value={f.end} onChange={(e) => set("end", e.target.value)} /></Field>
        </div>
        <Field label="Guests"><Input type="number" min={0} value={f.guests} onChange={(e) => set("guests", Number(e.target.value))} /></Field>
        <Field label="Area"><Input value={f.area} onChange={(e) => set("area", e.target.value)} placeholder="Private room, courtyard…" /></Field>
        <Field label="Client contact"><Input value={f.contactName} onChange={(e) => set("contactName", e.target.value)} /></Field>
        <Field label="Client phone"><Input value={f.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} /></Field>
        {money && <Field label="Booking value (AUD)"><Input type="number" min={0} value={f.value} onChange={(e) => set("value", e.target.value)} /></Field>}
        <Field label="Run sheet / notes" className="sm:col-span-2"><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Set menu, dietaries, AV, timings…" /></Field>
      </div>
      <p className="mt-3 text-[11.5px] text-mute">Staff see the time, area, guests and notes — never the client contact or booking value.</p>
    </Modal>
  );
}
