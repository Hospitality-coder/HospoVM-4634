import { useState } from "react";
import { CalendarCheck, CheckCircle2, Cloud, FileSpreadsheet, LayoutGrid, Plug, ReceiptText, Settings2, Truck } from "lucide-react";
import { useIntegrations, useUpdateIntegration } from "@/queries/admin";
import { useCan } from "@/lib/me";
import { timeAgo } from "@/lib/format";
import { Button, Card, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Reveal, Select } from "@/components/ui/kit";

type I = NonNullable<ReturnType<typeof useIntegrations>["data"]>[number];

const META: Record<string, { icon: typeof Plug; blurb: string; feeds: string; fields: { key: string; label: string; secret?: boolean }[] }> = {
  nomni: {
    icon: ReceiptText,
    blurb: "Point of sale across all three venues.",
    feeds: "Daily sales, covers and payment mix → Dashboard & Sales",
    fields: [{ key: "storeIds", label: "Store IDs (comma separated)" }, { key: "apiKey", label: "API key", secret: true }],
  },
  sevenrooms: {
    icon: CalendarCheck,
    blurb: "Reservations, guest profiles and function enquiries.",
    feeds: "Bookings and covers forecast → Dashboard, Events, CRM (Phase 2)",
    fields: [{ key: "venueGroupId", label: "Venue group ID" }, { key: "clientId", label: "Client ID" }, { key: "clientSecret", label: "Client secret", secret: true }],
  },
  flex: {
    icon: Truck,
    blurb: "Catering orders and corporate accounts.",
    feeds: "Catering orders → Catering (Phase 2), Events",
    fields: [{ key: "accountId", label: "Account ID" }, { key: "apiKey", label: "API key", secret: true }],
  },
  monday: {
    icon: LayoutGrid,
    blurb: "Project boards for marketing, maintenance and admin tasks.",
    feeds: "Task boards → Operations (Phase 2)",
    fields: [{ key: "boardId", label: "Board ID" }, { key: "apiToken", label: "API token", secret: true }],
  },
  excel: {
    icon: FileSpreadsheet,
    blurb: "Import and export spreadsheets — always available.",
    feeds: "CSV import for stock & sales, CSV export from every table",
    fields: [],
  },
  gdrive: {
    icon: Cloud,
    blurb: "Store SOPs, certificates and training files.",
    feeds: "Document links in SOPs, Training & Onboarding",
    fields: [{ key: "folderUrl", label: "Shared folder URL" }],
  },
};

const STATUS: Record<string, { label: string; tone: "jade" | "amber" | "mute" }> = {
  connected: { label: "Connected", tone: "jade" },
  pending: { label: "Setup pending", tone: "amber" },
  not_connected: { label: "Not connected", tone: "mute" },
};

export default function AdminIntegrations() {
  const q = useIntegrations();
  const can = useCan();
  const [edit, setEdit] = useState<I | null>(null);
  const editable = can("integrations", "edit");
  const connected = (q.data ?? []).filter((i) => i.status === "connected").length;

  return (
    <div>
      <PageHeader
        eyebrow="Connections"
        title="Integrations"
        subtitle={`Connect the systems the group already runs on. ${q.data ? `${connected} of ${q.data.length} connected.` : ""}`}
      />
      {q.isLoading && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(q.data ?? []).map((it, i) => {
          const m = META[it.key] ?? { icon: Plug, blurb: "", feeds: "", fields: [] };
          const st = STATUS[it.status] ?? STATUS.not_connected;
          const Icon = m.icon;
          return (
            <Reveal key={it.key} i={i}>
              <Card className="flex h-full flex-col p-5">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-paper-2 text-ink"><Icon className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-semibold">{it.name}</div>
                    <div className="text-[12.5px] text-mute">{m.blurb}</div>
                  </div>
                  <Pill tone={st.tone}>{it.status === "connected" && <CheckCircle2 className="mr-1 inline size-3" />}{st.label}</Pill>
                </div>
                <div className="mt-4 rounded-[10px] bg-paper-2/60 px-3 py-2 text-[12px] text-ink-2">{m.feeds}</div>
                <div className="mt-auto flex items-center justify-between pt-4">
                  <span className="text-[11.5px] text-mute">Updated {timeAgo(it.updatedAt)}</span>
                  {editable && (
                    <Button size="sm" variant="secondary" icon={<Settings2 className="size-3.5" />} onClick={() => setEdit(it)}>
                      {it.status === "connected" ? "Manage" : "Set up"}
                    </Button>
                  )}
                </div>
              </Card>
            </Reveal>
          );
        })}
      </div>
      <p className="mt-6 text-[12px] text-mute">Live data sync for Nomni, SevenRooms, Flex and Monday.com is enabled once API credentials are supplied by each provider. Credentials are only visible to admin.</p>
      {edit && <ConfigModal it={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function ConfigModal({ it, onClose }: { it: I; onClose: () => void }) {
  const save = useUpdateIntegration();
  const m = META[it.key];
  const [status, setStatus] = useState(it.status);
  const [cfg, setCfg] = useState<Record<string, string>>((it.config as Record<string, string> | null) ?? {});
  return (
    <Modal
      open
      onClose={onClose}
      eyebrow="Integration"
      title={it.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} onClick={() => save.mutate({ key: it.key, status, config: cfg }, { onSuccess: onClose })}>Save</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="not_connected">Not connected</option>
            <option value="pending">Setup pending</option>
            <option value="connected">Connected</option>
          </Select>
        </Field>
        {(m?.fields ?? []).map((f) => (
          <Field key={f.key} label={f.label}>
            <Input type={f.secret ? "password" : "text"} value={cfg[f.key] ?? ""} onChange={(e) => setCfg({ ...cfg, [f.key]: e.target.value })} autoComplete="off" />
          </Field>
        ))}
        {m && m.fields.length === 0 && <p className="text-[12.5px] text-mute">No credentials needed — CSV import and export work out of the box.</p>}
      </div>
    </Modal>
  );
}
