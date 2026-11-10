import { useEffect, useState } from "react";
import { Building2, Copy, Eye, EyeOff, KeyRound, Save, SlidersHorizontal, ToggleRight, TriangleAlert, Users } from "lucide-react";
import { useSettings, useSetRoleDefaults, useSetModules, useVenuesAdmin, useUpdateVenue, useSetPasswordPolicy, useBulkSetPassword } from "@/queries/admin";
import { useVenue } from "@/lib/venue";
import { toast } from "@/lib/toast";
import { MIN_PASSWORD } from "../../../shared/passwords";
import { cn } from "@/lib/utils";
import { MODULES, DEFAULT_ROLE_LEVELS, SENSITIVE, type Level } from "../../../shared/modules";
import { Button, Card, CardHeader, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Reveal, Select, Tabs, Toggle } from "@/components/ui/kit";

type Tab = "roles" | "modules" | "venues" | "passwords";
type Matrix = Record<"manager" | "staff", Record<string, Level>>;

export default function AdminSettings() {
  const [tab, setTab] = useState<Tab>("roles");
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Settings" subtitle="Role defaults, which modules are switched on, staff passwords and venue details for the whole group." />
      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        items={[
          { value: "roles", label: <span className="inline-flex items-center gap-1.5"><SlidersHorizontal className="size-3.5" /> Role defaults</span> },
          { value: "modules", label: <span className="inline-flex items-center gap-1.5"><ToggleRight className="size-3.5" /> Modules</span> },
          { value: "venues", label: <span className="inline-flex items-center gap-1.5"><Building2 className="size-3.5" /> Venues</span> },
          { value: "passwords", label: <span className="inline-flex items-center gap-1.5"><KeyRound className="size-3.5" /> Passwords</span> },
        ]}
      />
      {tab === "roles" && <RoleDefaults />}
      {tab === "modules" && <Modules />}
      {tab === "venues" && <Venues />}
      {tab === "passwords" && <Passwords />}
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

/* ───────── Passwords ───────── */

function Passwords() {
  const q = useSettings();
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorNote error={q.error} />;
  if (!q.data) return null;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Reveal i={0}><PolicyCard policy={q.data.passwordPolicy} /></Reveal>
      <Reveal i={1}><BulkCard defaultPassword={q.data.passwordPolicy.defaultPassword} /></Reveal>
    </div>
  );
}

function PwField({ value, onChange, label, hint }: { value: string; onChange: (v: string) => void; label: string; hint?: string }) {
  const [show, setShow] = useState(true);
  return (
    <Field label={label} hint={hint}>
      <div className="flex gap-2">
        <Input type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} className="font-mono" autoComplete="new-password" placeholder="e.g. teahouse2026" />
        <Button variant="secondary" icon={show ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} />
        <Button variant="secondary" icon={<Copy className="size-3.5" />} disabled={!value} onClick={() => { navigator.clipboard?.writeText(value); toast("Copied"); }} aria-label="Copy password" />
      </div>
    </Field>
  );
}

function PolicyCard({ policy }: { policy: { defaultPassword: string | null; requireChange: boolean } }) {
  const save = useSetPasswordPolicy();
  const [pw, setPw] = useState(policy.defaultPassword ?? "");
  const [requireChange, setRequireChange] = useState(policy.requireChange);
  const tooShort = pw.length > 0 && pw.trim().length < MIN_PASSWORD;
  const dirty = pw !== (policy.defaultPassword ?? "") || requireChange !== policy.requireChange;
  return (
    <Card>
      <CardHeader eyebrow="New accounts" title="Default staff password" />
      <div className="space-y-4 px-5 pb-5">
        <p className="text-[12.5px] text-mute">
          Every new account you create starts with this password, so staff only need their full name and one password you choose. You can still type a different one when creating someone.
        </p>
        <PwField label="Group default password" value={pw} onChange={setPw} hint={tooShort ? `At least ${MIN_PASSWORD} characters.` : "Leave blank to get a simple suggestion each time instead."} />
        <div className="flex items-center justify-between gap-3 rounded-[10px] border border-line px-3 py-2.5">
          <div className="text-[12.5px]">
            <div className="font-medium text-ink">Ask new staff to pick their own password</div>
            <div className="text-mute">Off = the password you set is the one they keep using.</div>
          </div>
          <Toggle checked={requireChange} onChange={setRequireChange} />
        </div>
        <div className="flex justify-end">
          <Button icon={<Save className="size-4" />} loading={save.isPending} disabled={!dirty || tooShort} onClick={() => save.mutate({ defaultPassword: pw.trim() ? pw.trim() : null, requireChange })}>
            Save
          </Button>
        </div>
      </div>
    </Card>
  );
}

function BulkCard({ defaultPassword }: { defaultPassword: string | null }) {
  const { venues } = useVenue();
  const bulk = useBulkSetPassword();
  const [pw, setPw] = useState(defaultPassword ?? "");
  const [who, setWho] = useState<"staff" | "staff+managers">("staff");
  const [venueId, setVenueId] = useState(0);
  const [requireChange, setRequireChange] = useState(false);
  const [signOut, setSignOut] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const scope = `${who === "staff" ? "all staff" : "all staff and venue managers"}${venueId ? ` at ${venues.find((v) => v.id === venueId)?.name ?? "this venue"}` : " across every venue"}`;
  const run = () =>
    bulk.mutate(
      { password: pw, roles: who === "staff" ? ["staff"] : ["staff", "manager"], venueId: venueId || null, requireChange, signOut },
      {
        onSuccess: (r) => {
          setConfirm(false);
          navigator.clipboard?.writeText(pw).catch(() => {});
          toast(`Password set for ${r.count} ${r.count === 1 ? "person" : "people"} — copied to clipboard`);
        },
      },
    );
  return (
    <Card>
      <CardHeader eyebrow="Everyone at once" title="Set one password for a team" />
      <div className="space-y-4 px-5 pb-5">
        <p className="text-[12.5px] text-mute">Replace the password of a whole team in one go — handy when people forget theirs or you want everyone on the same simple password. Administrator accounts are never changed.</p>
        <PwField label="New password" value={pw} onChange={setPw} hint={pw.length > 0 && pw.length < MIN_PASSWORD ? `At least ${MIN_PASSWORD} characters.` : undefined} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Who">
            <Select value={who} onChange={(e) => setWho(e.target.value as typeof who)}>
              <option value="staff">Staff only</option>
              <option value="staff+managers">Staff + venue managers</option>
            </Select>
          </Field>
          <Field label="Venue">
            <Select value={venueId} onChange={(e) => setVenueId(Number(e.target.value))}>
              <option value={0}>Every venue</option>
              {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 rounded-[10px] border border-line px-3 py-2.5 text-[12.5px]">
            <span><span className="font-medium text-ink">Ask them to pick their own at next sign-in</span></span>
            <Toggle checked={requireChange} onChange={setRequireChange} />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-[10px] border border-line px-3 py-2.5 text-[12.5px]">
            <span><span className="font-medium text-ink">Sign them out now</span><span className="block text-mute">Off = anyone already signed in stays signed in.</span></span>
            <Toggle checked={signOut} onChange={setSignOut} />
          </div>
        </div>
        <div className="flex justify-end">
          <Button icon={<Users className="size-4" />} disabled={pw.length < MIN_PASSWORD} onClick={() => setConfirm(true)}>Apply to team…</Button>
        </div>
      </div>
      {confirm && (
        <Modal
          open
          onClose={() => setConfirm(false)}
          eyebrow="Confirm"
          title="Change everyone's password?"
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button>
              <Button variant="danger" loading={bulk.isPending} onClick={run}>Yes, set password</Button>
            </>
          }
        >
          <div className="space-y-3 text-[13px]">
            <p>This sets the password for <b>{scope}</b> to <span className="rounded bg-paper-2 px-1.5 py-0.5 font-mono">{pw}</span>. Their old passwords stop working straight away.</p>
            <p className="flex gap-2 rounded-[10px] bg-amber/10 px-3 py-2.5 text-[12.5px] text-[#8a5d0f]">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" /> With a shared password, anyone who knows a colleague's full name can sign in as them. Keep it to the team.
            </p>
            {requireChange && <Pill tone="amber">Each person will be asked to choose their own password next time</Pill>}
          </div>
        </Modal>
      )}
    </Card>
  );
}
