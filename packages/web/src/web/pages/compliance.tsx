import { useMemo, useState } from "react";
import { BadgeCheck, Download, FileWarning, Plus, ShieldCheck, ShieldAlert, Trash2 } from "lucide-react";
import { useCerts, useSaveCert, useDeleteCert } from "@/queries/training";
import { useDirectory } from "@/queries/admin";
import { useVenue } from "@/lib/venue";
import { shortDate, daysUntil } from "@/lib/format";
import { downloadCsv } from "@/lib/csv";
import { Avatar, Button, Card, Empty, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Reveal, Select, Stat, Tabs, Toggle } from "@/components/ui/kit";
import { VenueTabs } from "@/components/venue-tabs";

type Cert = NonNullable<ReturnType<typeof useCerts>["data"]>["certs"][number];
const TYPES = ["RSA (Responsible Service of Alcohol)", "Food Handler", "Food Safety Supervisor", "First Aid (HLTAID011)", "Working with Children Check", "Fire Warden", "Allergen Awareness"];

export default function Compliance() {
  const { venueId } = useVenue();
  const q = useCerts(venueId);
  const [filter, setFilter] = useState<"all" | "expiring" | "expired" | "valid">("all");
  const [editing, setEditing] = useState<Cert | "new" | null>(null);

  const certs = useMemo(
    () =>
      (q.data?.certs ?? [])
        .filter((c) => filter === "all" || c.state === filter)
        .sort((a, b) => (a.expiresAt ?? "9999").localeCompare(b.expiresAt ?? "9999")),
    [q.data, filter],
  );
  const all = q.data?.certs ?? [];
  const count = (s: string) => all.filter((c) => c.state === s).length;

  return (
    <div>
      <PageHeader
        eyebrow="Training & Compliance"
        title="Compliance"
        subtitle="RSA, food safety and first aid certificates, with 30-day expiry warnings."
        actions={
          <>
            {q.data?.canEdit && <VenueTabs allowAll />}
            <Button variant="secondary" icon={<Download className="size-4" />} disabled={!all.length} onClick={() => downloadCsv("certificates.csv", all.map((c) => ({ name: c.name, type: c.type, number: c.number, issued: c.issuedAt, expires: c.expiresAt, verified: c.verified ? "yes" : "no", status: c.state })))}>
              Export
            </Button>
            {q.data?.canEdit && <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>Add certificate</Button>}
          </>
        }
      />
      {q.isLoading && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      {q.data && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Reveal i={0}><Stat label="On file" value={all.length} icon={<BadgeCheck className="size-4" />} /></Reveal>
            <Reveal i={1}><Stat label="Valid" value={count("valid")} tone="up" sub="Current" icon={<ShieldCheck className="size-4" />} /></Reveal>
            <Reveal i={2}><Stat label="Expiring" value={count("expiring")} tone={count("expiring") ? "down" : "flat"} sub="Within 30 days" icon={<ShieldAlert className="size-4" />} /></Reveal>
            <Reveal i={3}><Stat label="Expired" value={count("expired")} tone={count("expired") ? "down" : "flat"} sub="Action required" icon={<FileWarning className="size-4" />} /></Reveal>
          </div>
          <Tabs
            className="mb-4"
            value={filter}
            onChange={setFilter}
            items={[{ value: "all", label: "All" }, { value: "expiring", label: "Expiring" }, { value: "expired", label: "Expired" }, { value: "valid", label: "Valid" }]}
          />
          {certs.length === 0 ? (
            <Card><Empty icon={<ShieldCheck className="size-5" />} title="Nothing here" body="No certificates match this filter." /></Card>
          ) : (
            <Card className="divide-y divide-line/70">
              {certs.map((c, i) => {
                const d = c.expiresAt ? daysUntil(c.expiresAt) : null;
                return (
                  <Reveal key={c.id} i={i}>
                    <button
                      disabled={!q.data.canEdit}
                      onClick={() => setEditing(c)}
                      className="flex w-full flex-wrap items-center gap-3 px-4 py-3.5 text-left transition enabled:hover:bg-paper-2/50 sm:flex-nowrap"
                    >
                      <Avatar name={c.name} color={c.avatarColor} size={34} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-medium">{c.name}</div>
                        <div className="truncate text-[12px] text-mute">{c.type}{c.number ? ` · #${c.number}` : ""}</div>
                      </div>
                      <div className="text-right text-[12px]">
                        <div className="text-mute">{c.expiresAt ? `Expires ${shortDate(c.expiresAt)}` : "No expiry"}</div>
                        {d != null && c.state !== "valid" && <div className={d < 0 ? "text-cinnabar" : "text-[#8f5f0c]"}>{d < 0 ? `${-d} days ago` : `in ${d} days`}</div>}
                      </div>
                      <div className="flex gap-1.5">
                        {c.verified ? <Pill tone="jade">Verified</Pill> : <Pill tone="mute">Unverified</Pill>}
                        <Pill tone={c.state === "expired" ? "red" : c.state === "expiring" ? "amber" : "jade"}>{c.state}</Pill>
                      </div>
                    </button>
                  </Reveal>
                );
              })}
            </Card>
          )}
        </>
      )}
      {editing && <CertModal cert={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function CertModal({ cert, onClose }: { cert: Cert | null; onClose: () => void }) {
  const dir = useDirectory();
  const save = useSaveCert();
  const del = useDeleteCert();
  const [f, setF] = useState({
    userId: cert?.userId ?? "",
    type: cert?.type ?? TYPES[0],
    number: cert?.number ?? "",
    issuedAt: cert?.issuedAt ?? "",
    expiresAt: cert?.expiresAt ?? "",
    verified: cert?.verified ?? false,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  return (
    <Modal
      open
      onClose={onClose}
      eyebrow="Certificate"
      title={cert ? cert.name : "Add certificate"}
      footer={
        <>
          {cert && <Button variant="danger" className="mr-auto" icon={<Trash2 className="size-4" />} loading={del.isPending} onClick={() => del.mutate({ id: cert.id }, { onSuccess: onClose })}>Remove</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={!f.userId || !f.type} onClick={() => save.mutate({ id: cert?.id, ...f }, { onSuccess: onClose })}>Save</Button>
        </>
      }
    >
      <div className="grid gap-4">
        {!cert && (
          <Field label="Team member">
            <Select value={f.userId} onChange={(e) => set("userId", e.target.value)}>
              <option value="">{dir.isLoading ? "Loading…" : "Choose…"}</option>
              {(dir.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} — {p.position}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Type">
          <Select value={f.type} onChange={(e) => set("type", e.target.value)}>
            {[...new Set([...TYPES, f.type])].map((t) => <option key={t}>{t}</option>)}
          </Select>
        </Field>
        <Field label="Certificate number"><Input value={f.number} onChange={(e) => set("number", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Issued"><Input type="date" value={f.issuedAt} onChange={(e) => set("issuedAt", e.target.value)} /></Field>
          <Field label="Expires"><Input type="date" value={f.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} /></Field>
        </div>
        <div className="flex items-center justify-between rounded-[10px] border border-line px-3 py-2.5 text-[13px]">
          Sighted & verified by manager <Toggle checked={f.verified} onChange={(v) => set("verified", v)} />
        </div>
      </div>
    </Modal>
  );
}
