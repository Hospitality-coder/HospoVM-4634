import { useEffect, useMemo, useState } from "react";
import { KeyRound, Plus, Search, ShieldCheck, UserCog, UserX, UserCheck, Route as RouteIcon, Copy } from "lucide-react";
import { useUsers, useUser, useCreateUser, useUpdateUser, useSetPermissions, useResetPassword, useSetActive, useSettings } from "@/queries/admin";
import { useJourneyOptions } from "@/queries/onboarding";
import { useVenue } from "@/lib/venue";
import { useMe } from "@/lib/me";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { MODULES, DEFAULT_ROLE_LEVELS, SENSITIVE, type Level, type ModuleKey, type Role } from "../../../shared/modules";
import { Avatar, Button, Card, Empty, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Reveal, Select, Tabs } from "@/components/ui/kit";

type U = NonNullable<ReturnType<typeof useUsers>["data"]>[number];

function tempPassword() {
  const words = ["Jasmine", "Oolong", "Dumpling", "Lantern", "Bamboo", "Lotus", "Pearl", "Dragon"];
  return `${words[Math.floor(Math.random() * words.length)]}-${Math.floor(1000 + Math.random() * 9000)}!`;
}

export default function AdminUsers() {
  const q = useUsers();
  const { venues } = useVenue();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<"all" | Role>("all");
  const [showInactive, setShowInactive] = useState(false);
  const [edit, setEdit] = useState<U | "new" | null>(null);
  const [perms, setPerms] = useState<U | null>(null);
  const [reset, setReset] = useState<U | null>(null);

  const list = useMemo(
    () =>
      (q.data ?? [])
        .filter((u) => (role === "all" || u.role === role) && (showInactive || u.active) && (!search || `${u.name} ${u.email} ${u.position}`.toLowerCase().includes(search.toLowerCase())))
        .sort((a, b) => ["admin", "manager", "staff"].indexOf(a.role) - ["admin", "manager", "staff"].indexOf(b.role) || a.name.localeCompare(b.name)),
    [q.data, role, search, showInactive],
  );

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        title="Users & Access"
        subtitle="Create accounts, pick venues and fine-tune what each person can see. There's no public sign-up."
        actions={<Button icon={<Plus className="size-4" />} onClick={() => setEdit("new")}>Create account</Button>}
      />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Tabs value={role} onChange={setRole} items={[{ value: "all", label: "Everyone" }, { value: "admin", label: "Admin" }, { value: "manager", label: "Managers" }, { value: "staff", label: "Staff" }]} />
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-[12.5px] text-mute"><input type="checkbox" aria-label="Show deactivated" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="accent-[var(--cinnabar)]" /> Show deactivated</label>
          <div className="relative w-full md:w-64">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search people" className="pl-9" />
          </div>
        </div>
      </div>
      {q.isLoading && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      {q.data && list.length === 0 && <Card><Empty title="No one matches" /></Card>}
      {list.length > 0 && (
        <Card className="divide-y divide-line/70">
          {list.map((u, i) => (
            <Reveal key={u.id} i={Math.min(i, 12)}>
              <div className={cn("flex flex-wrap items-center gap-3 px-4 py-3.5 md:flex-nowrap", !u.active && "opacity-55")}>
                <Avatar name={u.name} color={u.avatarColor} size={38} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[14px] font-semibold">{u.name}</span>
                    <Pill tone={u.role === "admin" ? "ink" : u.role === "manager" ? "gold" : "mute"}>{u.role}</Pill>
                    {!u.active && <Pill tone="red">Deactivated</Pill>}
                    {u.mustChangePassword && <Pill tone="amber">Temp password</Pill>}
                  </div>
                  <div className="truncate text-[12px] text-mute">{u.position}{u.email ? ` · ${u.email}` : ""}</div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {u.venueIds.map((v) => {
                    const vv = venues.find((x) => x.id === v);
                    return <Pill key={v} tone={vv?.brand === "davids" ? "navy" : "red"}>{vv?.shortName ?? v}</Pill>;
                  })}
                </div>
                {u.onboarding && (
                  <Pill tone={u.onboarding.status === "approved" ? "jade" : u.onboarding.status === "awaiting_approval" ? "gold" : "amber"}>
                    <RouteIcon className="size-3" /> {u.onboarding.status === "approved" ? "Onboarded" : u.onboarding.status === "awaiting_approval" ? "Awaiting approval" : "Onboarding"}
                  </Pill>
                )}
                <div className="flex gap-0.5">
                  <Button size="sm" variant="ghost" icon={<UserCog className="size-3.5" />} onClick={() => setEdit(u)}>Edit</Button>
                  {u.role !== "admin" && <Button size="sm" variant="ghost" icon={<ShieldCheck className="size-3.5" />} onClick={() => setPerms(u)}>Access</Button>}
                  <Button size="sm" variant="ghost" icon={<KeyRound className="size-3.5" />} onClick={() => setReset(u)} aria-label="Reset password" />
                  <ActiveToggle u={u} />
                </div>
              </div>
            </Reveal>
          ))}
        </Card>
      )}
      {edit && <UserModal u={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {perms && <PermsModal u={perms} onClose={() => setPerms(null)} />}
      {reset && <ResetModal u={reset} onClose={() => setReset(null)} />}
    </div>
  );
}

function ActiveToggle({ u }: { u: U }) {
  const me = useMe();
  const m = useSetActive();
  if (u.id === me.id) return null;
  return (
    <Button size="sm" variant="ghost" loading={m.isPending} icon={u.active ? <UserX className="size-3.5" /> : <UserCheck className="size-3.5" />} onClick={() => m.mutate({ id: u.id, active: !u.active })} aria-label={u.active ? "Deactivate" : "Reactivate"} title={u.active ? "Deactivate" : "Reactivate"} />
  );
}

function UserModal({ u, onClose }: { u: U | null; onClose: () => void }) {
  const { venues } = useVenue();
  const journeys = useJourneyOptions();
  const create = useCreateUser();
  const update = useUpdateUser();
  const [f, setF] = useState({
    name: u?.name ?? "",
    email: u?.email ?? "",
    password: tempPassword(),
    role: (u?.role ?? "staff") as Role,
    position: u?.position ?? "Team Member",
    department: u?.department ?? "FOH",
    phone: u?.phone ?? "",
    hourlyRate: u?.hourlyRate ?? 30,
    employmentType: u?.employmentType ?? "Casual",
    startDate: u?.startDate ?? "",
    venueIds: u?.venueIds ?? (venues[0] ? [venues[0].id] : []),
    journeyId: (u?.onboarding?.journeyId ?? 0) as number,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  useEffect(() => {
    if (!u && f.role === "staff" && !f.journeyId && journeys.data?.length) set("journeyId", journeys.data[0].id);
  }, [journeys.data, u, f.role, f.journeyId]);
  const toggleVenue = (id: number) => set("venueIds", f.venueIds.includes(id) ? f.venueIds.filter((x) => x !== id) : [...f.venueIds, id]);
  const payload = {
    name: f.name, role: f.role, position: f.position, department: f.department, phone: f.phone || null, hourlyRate: f.hourlyRate,
    employmentType: f.employmentType, startDate: f.startDate || null, venueIds: f.role === "admin" ? venues.map((v) => v.id) : f.venueIds,
    journeyId: f.role === "staff" ? f.journeyId || null : null,
  };
  const pending = create.isPending || update.isPending;
  const submit = () => {
    if (u) update.mutate({ id: u.id, ...payload, email: f.email.trim() }, { onSuccess: onClose });
    else
      create.mutate(
        { ...payload, email: f.email.trim(), password: f.password },
        {
          onSuccess: (r) => {
            navigator.clipboard?.writeText(`Name: ${r.login}\nPassword: ${f.password}`).catch(() => {});
            toast("Login copied — they sign in with their full name");
            onClose();
          },
        },
      );
  };
  const journeyChanged = u && u.role === "staff" && (u.onboarding?.journeyId ?? 0) !== f.journeyId;

  return (
    <Modal
      open
      wide
      onClose={onClose}
      eyebrow={u ? "Edit account" : "New account"}
      title={u ? u.name : "Create account"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={pending} disabled={f.name.trim().length < 3 || (!u && f.password.length < 8) || (f.role !== "admin" && !f.venueIds.length)} onClick={submit}>
            {u ? "Save changes" : "Create account"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full legal name" hint="This is their sign-in name. Must be unique — add a middle name if two people share one.">
          <Input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Grace Mei Liu" autoCapitalize="words" />
        </Field>
        <Field label="Email (optional)" hint="Not used to sign in. Leave blank if they don't have one.">
          <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
        {!u && (
          <Field label="Temporary password" hint="They'll be asked to change it on first login." className="sm:col-span-2">
            <div className="flex gap-2">
              <Input value={f.password} onChange={(e) => set("password", e.target.value)} className="font-mono" />
              <Button variant="secondary" icon={<Copy className="size-3.5" />} onClick={() => { navigator.clipboard?.writeText(f.password); toast("Copied"); }} aria-label="Copy password" />
              <Button variant="secondary" onClick={() => set("password", tempPassword())}>New</Button>
            </div>
          </Field>
        )}
        <Field label="Role">
          <Select value={f.role} onChange={(e) => set("role", e.target.value as Role)}>
            <option value="staff">Staff</option><option value="manager">Venue manager</option><option value="admin">Administrator</option>
          </Select>
        </Field>
        <Field label="Position"><Input value={f.position} onChange={(e) => set("position", e.target.value)} /></Field>
        <Field label="Department">
          <Select value={f.department} onChange={(e) => set("department", e.target.value)}>
            {["FOH", "Kitchen", "Bar", "Tea", "Management"].map((d) => <option key={d}>{d}</option>)}
          </Select>
        </Field>
        <Field label="Employment">
          <Select value={f.employmentType} onChange={(e) => set("employmentType", e.target.value)}>
            {["Casual", "Part-time", "Full-time", "Salaried"].map((d) => <option key={d}>{d}</option>)}
          </Select>
        </Field>
        <Field label="Hourly rate (AUD)"><Input type="number" min={0} step="0.01" value={f.hourlyRate} onChange={(e) => set("hourlyRate", Number(e.target.value))} /></Field>
        <Field label="Start date"><Input type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        {f.role !== "admin" && (
          <Field label={f.role === "manager" ? "Venues they manage" : "Venues they work at"} className="sm:col-span-2">
            <div className="flex flex-wrap gap-2">
              {venues.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => toggleVenue(v.id)}
                  className={cn("rounded-[10px] border px-3 py-2 text-[12.5px] font-medium transition", f.venueIds.includes(v.id) ? (v.brand === "davids" ? "border-navy bg-navy text-white" : "border-cinnabar bg-cinnabar text-white") : "border-line text-mute hover:border-ink/40")}
                >
                  {v.name}
                </button>
              ))}
            </div>
          </Field>
        )}
        {f.role === "staff" && (
          <Field label="Onboarding journey" hint={journeyChanged ? "Changing the journey restarts their onboarding from step one." : "Their first screen will be this path. The app unlocks when a manager approves it."} className="sm:col-span-2">
            <Select value={f.journeyId} onChange={(e) => set("journeyId", Number(e.target.value))}>
              <option value={0}>No onboarding (full access now)</option>
              {(journeys.data ?? []).map((j) => <option key={j.id} value={j.id}>{j.name} · {j.steps} steps</option>)}
            </Select>
          </Field>
        )}
      </div>
    </Modal>
  );
}

const LEVELS: { v: Level; label: string }[] = [{ v: "none", label: "Hidden" }, { v: "view", label: "View" }, { v: "edit", label: "Edit" }];

function PermsModal({ u, onClose }: { u: U; onClose: () => void }) {
  const q = useUser(u.id);
  const settings = useSettings();
  const save = useSetPermissions();
  const [ov, setOv] = useState<Record<string, Level | null> | null>(null);
  useEffect(() => {
    if (q.data && !ov) setOv(q.data.overrides as Record<string, Level>);
  }, [q.data, ov]);
  const role = u.role as "manager" | "staff";
  const defaults = (settings.data?.roleDefaults?.[role] ?? DEFAULT_ROLE_LEVELS[role]) as Record<ModuleKey, Level>;
  const groups = [...new Set(MODULES.map((m) => m.group))];

  return (
    <Modal
      open
      wide
      onClose={onClose}
      eyebrow={`Access · ${role}`}
      title={u.name}
      footer={
        <>
          <Button variant="ghost" className="mr-auto" onClick={() => setOv({})}>Reset to role defaults</Button>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={!ov} onClick={() => ov && save.mutate({ id: u.id, overrides: ov }, { onSuccess: onClose })}>Save access</Button>
        </>
      }
    >
      {(q.isLoading || settings.isLoading || !ov) && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      {ov && (
        <div className="space-y-5">
          <p className="text-[12.5px] text-mute">Areas follow the {role} defaults unless you override them. Sensitive areas (sales, wages, stock costs) can never be edited by staff.</p>
          {groups.map((g) => (
            <div key={g}>
              <div className="mb-2 flex items-center gap-3"><span className="eyebrow">{g}</span><span className="gold-rule" /></div>
              <div className="divide-y divide-line/60 rounded-[12px] border border-line">
                {MODULES.filter((m) => m.group === g).map((m) => {
                  const cur = ov[m.key] ?? null;
                  const eff = cur ?? defaults[m.key];
                  return (
                    <div key={m.key} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[13px] font-medium">
                          {m.label}
                          {m.sensitive && <Pill tone="red" className="!px-1.5 !py-0 text-[10px]">$</Pill>}
                          {cur && <Pill tone="gold" className="!px-1.5 !py-0 text-[10px]">Override</Pill>}
                        </div>
                        <div className="text-[11.5px] text-mute">{eff === "edit" ? m.editMeans : eff === "view" ? m.viewMeans : "Hidden from menu"}</div>
                      </div>
                      <div className="inline-flex rounded-[9px] border border-line bg-paper-2/60 p-0.5">
                        {LEVELS.map((l) => {
                          const disabled = role === "staff" && SENSITIVE.has(m.key) && l.v === "edit";
                          return (
                            <button
                              key={l.v}
                              disabled={disabled}
                              onClick={() => setOv({ ...ov, [m.key]: l.v === defaults[m.key] ? null : l.v })}
                              className={cn(
                                "rounded-[7px] px-2.5 py-1 text-[11.5px] font-medium transition disabled:cursor-not-allowed disabled:opacity-30",
                                eff === l.v ? (l.v === "none" ? "bg-ink text-white" : l.v === "view" ? "bg-gold text-white" : "bg-jade text-white") : "text-mute hover:text-ink",
                              )}
                            >
                              {l.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

function ResetModal({ u, onClose }: { u: U; onClose: () => void }) {
  const m = useResetPassword();
  const [pw, setPw] = useState(tempPassword());
  return (
    <Modal
      open
      onClose={onClose}
      eyebrow="Reset password"
      title={u.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={m.isPending} disabled={pw.length < 8} onClick={() => m.mutate({ id: u.id, password: pw }, { onSuccess: () => { navigator.clipboard?.writeText(pw).catch(() => {}); onClose(); } })}>Set temporary password</Button>
        </>
      }
    >
      <Field label="Temporary password" hint="They'll be signed out everywhere and asked to choose a new password next time they log in.">
        <div className="flex gap-2">
          <Input value={pw} onChange={(e) => setPw(e.target.value)} className="font-mono" />
          <Button variant="secondary" onClick={() => setPw(tempPassword())}>New</Button>
        </div>
      </Field>
    </Modal>
  );
}
