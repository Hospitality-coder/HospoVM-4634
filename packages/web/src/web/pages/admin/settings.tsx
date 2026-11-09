import { useEffect, useState } from "react";
import { Building2, Save, SlidersHorizontal, ToggleRight } from "lucide-react";
import { useSettings, useSetRoleDefaults, useSetModules, useVenuesAdmin, useUpdateVenue } from "@/queries/admin";
import { cn } from "@/lib/utils";
import { MODULES, DEFAULT_ROLE_LEVELS, SENSITIVE, type Level } from "../../../shared/modules";
import { Button, Card, CardHeader, ErrorNote, Field, Input, Loading, PageHeader, Pill, Reveal, Tabs, Toggle } from "@/components/ui/kit";

type Tab = "roles" | "modules" | "venues";
type Matrix = Record<"manager" | "staff", Record<string, Level>>;

export default function AdminSettings() {
  const [tab, setTab] = useState<Tab>("roles");
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Settings" subtitle="Role defaults, which modules are switched on, and venue details for the whole group." />
      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        items={[
          { value: "roles", label: <span className="inline-flex items-center gap-1.5"><SlidersHorizontal className="size-3.5" /> Role defaults</span> },
          { value: "modules", label: <span className="inline-flex items-center gap-1.5"><ToggleRight className="size-3.5" /> Modules</span> },
          { value: "venues", label: <span className="inline-flex items-center gap-1.5"><Building2 className="size-3.5" /> Venues</span> },
        ]}
      />
      {tab === "roles" && <RoleDefaults />}
      {tab === "modules" && <Modules />}
      {tab === "venues" && <Venues />}
    </div>
  );
}

const LEVELS: { v: Level; label: string }[] = [{ v: "none", label: "Hidden" }, { v: "view", label: "View" }, { v: "edit", label: "Edit" }];

function LevelPicker({ value, onChange, disabledEdit }: { value: Level; onChange: (v: Level) => void; disabledEdit?: boolean }) {
  return (
    <div className="inline-flex rounded-[9px] border border-line bg-paper-2/60 p-0.5">
      {LEVELS.map((l) => (
        <button
          key={l.v}
          disabled={disabledEdit && l.v === "edit"}
          onClick={() => onChange(l.v)}
          className={cn(
            "rounded-[7px] px-2 py-1 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-30 md:px-2.5 md:text-[11.5px]",
            value === l.v ? (l.v === "none" ? "bg-ink text-white" : l.v === "view" ? "bg-gold text-white" : "bg-jade text-white") : "text-mute hover:text-ink",
          )}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

function RoleDefaults() {
  const q = useSettings();
  const save = useSetRoleDefaults();
  const [m, setM] = useState<Matrix | null>(null);
  useEffect(() => {
    if (q.data && !m) {
      const rd = q.data.roleDefaults as Partial<Matrix>;
      setM({
        manager: { ...DEFAULT_ROLE_LEVELS.manager, ...rd.manager },
        staff: { ...DEFAULT_ROLE_LEVELS.staff, ...rd.staff },
      });
    }
  }, [q.data, m]);

  if (q.isLoading || (!m && !q.error)) return <Loading />;
  if (q.error) return <ErrorNote error={q.error} />;
  if (!m) return null;
  const groups = [...new Set(MODULES.map((x) => x.group))];
  const set = (role: "manager" | "staff", key: string, v: Level) => setM({ ...m, [role]: { ...m[role], [key]: v } });

  return (
    <Card>
      <CardHeader
        eyebrow="Applies to everyone in the role"
        title="Default access"
        action={
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setM({ manager: { ...DEFAULT_ROLE_LEVELS.manager }, staff: { ...DEFAULT_ROLE_LEVELS.staff } })}>Restore originals</Button>
            <Button size="sm" icon={<Save className="size-3.5" />} loading={save.isPending} onClick={() => save.mutate(m)}>Save defaults</Button>
          </div>
        }
      />
      <div className="px-4 pb-4 md:px-5">
        <p className="mb-4 text-[12.5px] text-mute">Per-person overrides on the Users page take priority over these. Admin always has full access. Staff can never edit sensitive ($) areas, and the server strips dollar values from anything staff can see.</p>
        <div className="hidden grid-cols-[1fr_auto_auto] gap-4 px-3 pb-2 text-[11px] font-semibold tracking-[0.12em] text-mute uppercase md:grid">
          <span>Area</span><span className="w-[178px] text-center">Manager</span><span className="w-[178px] text-center">Staff</span>
        </div>
        <div className="space-y-5">
          {groups.map((g) => (
            <div key={g}>
              <div className="mb-2 flex items-center gap-3"><span className="eyebrow">{g}</span><span className="gold-rule" /></div>
              <div className="divide-y divide-line/60 rounded-[12px] border border-line">
                {MODULES.filter((x) => x.group === g).map((mod) => (
                  <div key={mod.key} className="grid gap-2 px-3 py-2.5 md:grid-cols-[1fr_auto_auto] md:items-center md:gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[13px] font-medium">
                        {mod.label}
                        {mod.sensitive && <Pill tone="red" className="!px-1.5 !py-0 text-[10px]">$</Pill>}
                        {mod.phase === 2 && <Pill tone="mute" className="!px-1.5 !py-0 text-[10px]">Phase 2</Pill>}
                      </div>
                      <div className="text-[11.5px] text-mute">View: {mod.viewMeans} · Edit: {mod.editMeans}</div>
                    </div>
                    <div className="flex items-center justify-between gap-2 md:block">
                      <span className="text-[11px] text-mute md:hidden">Manager</span>
                      <LevelPicker value={m.manager[mod.key] ?? "none"} onChange={(v) => set("manager", mod.key, v)} />
                    </div>
                    <div className="flex items-center justify-between gap-2 md:block">
                      <span className="text-[11px] text-mute md:hidden">Staff</span>
                      <LevelPicker value={m.staff[mod.key] ?? "none"} disabledEdit={SENSITIVE.has(mod.key)} onChange={(v) => set("staff", mod.key, v)} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

function Modules() {
  const q = useSettings();
  const save = useSetModules();
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorNote error={q.error} />;
  const enabled = (q.data?.modulesEnabled ?? {}) as Record<string, boolean>;
  const groups = [...new Set(MODULES.map((x) => x.group))];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {groups.map((g, gi) => (
        <Reveal key={g} i={gi}>
          <Card>
            <CardHeader eyebrow="Module group" title={g} />
            <div className="divide-y divide-line/60 px-4 pb-3 md:px-5">
              {MODULES.filter((x) => x.group === g).map((mod) => {
                const on = enabled[mod.key] !== false;
                return (
                  <div key={mod.key} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[13.5px] font-medium">
                        {mod.label}
                        {mod.phase === 2 && <Pill tone="mute" className="!px-1.5 !py-0 text-[10px]">Coming soon</Pill>}
                      </div>
                      <div className="text-[11.5px] text-mute">{on ? "Visible to anyone with access" : "Hidden for everyone, including admin"}</div>
                    </div>
                    <Toggle
                      checked={on}
                      disabled={save.isPending || mod.key === "dashboard"}
                      onChange={(v) => save.mutate({ ...enabled, [mod.key]: v })}
                    />
                  </div>
                );
              })}
            </div>
          </Card>
        </Reveal>
      ))}
    </div>
  );
}

type V = NonNullable<ReturnType<typeof useVenuesAdmin>["data"]>[number];

function Venues() {
  const q = useVenuesAdmin();
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorNote error={q.error} />;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {(q.data ?? []).map((v, i) => (
        <Reveal key={v.id} i={i}>
          <VenueCard v={v} />
        </Reveal>
      ))}
    </div>
  );
}

function VenueCard({ v }: { v: V }) {
  const save = useUpdateVenue();
  const [f, setF] = useState({ name: v.name, shortName: v.shortName, address: v.address ?? "", phone: v.phone ?? "", email: v.email ?? "", labourTarget: String(v.labourTarget) });
  const dirty = f.name !== v.name || f.shortName !== v.shortName || f.address !== (v.address ?? "") || f.phone !== (v.phone ?? "") || f.email !== (v.email ?? "") || Number(f.labourTarget) !== v.labourTarget;
  const davids = v.brand === "davids";
  const up = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Card className="overflow-hidden">
      <div className={cn("flex h-20 items-center justify-center", davids ? "bg-navy" : "bg-ink")}>
        <img src={davids ? "/images/davids-logo.png" : "/images/ot-logo.png"} alt={v.name} className="h-10 w-auto object-contain" />
      </div>
      <div className="space-y-3 p-4">
        <Field label="Venue name"><Input value={f.name} onChange={up("name")} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Short name"><Input value={f.shortName} onChange={up("shortName")} /></Field>
          <Field label="Labour target %"><Input type="number" min={0} max={100} step={0.5} value={f.labourTarget} onChange={up("labourTarget")} /></Field>
        </div>
        <Field label="Address"><Input value={f.address} onChange={up("address")} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phone"><Input value={f.phone} onChange={up("phone")} /></Field>
          <Field label="Email"><Input type="email" value={f.email} onChange={up("email")} /></Field>
        </div>
        <Button
          className="w-full"
          disabled={!dirty || !f.name || !f.shortName}
          loading={save.isPending}
          onClick={() =>
            save.mutate({
              id: v.id,
              name: f.name,
              shortName: f.shortName,
              address: f.address || null,
              phone: f.phone || null,
              email: f.email || null,
              labourTarget: Math.min(100, Math.max(0, Number(f.labourTarget) || 0)),
            })
          }
        >
          Save venue
        </Button>
      </div>
    </Card>
  );
}
