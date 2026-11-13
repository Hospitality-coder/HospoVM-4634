import { useEffect, useState } from "react";
import { Link } from "wouter";
import { BellOff, BellRing, MessageCircle, Phone, Smartphone, Trash2, UserRound } from "lucide-react";
import { useAccount, useRemoveAppDevice, useRemoveDevice, useSetPhone } from "@/queries/account";
import { useSetGroupMute } from "@/queries/hub";
import { currentSubscription, pushSupport } from "@/lib/push";
import { timeAgo } from "@/lib/format";
import { NotificationsCard } from "@/components/notifications";
import { Avatar, Button, Card, CardHeader, Empty, ErrorNote, Field, Input, Loading, PageHeader, Pill, Reveal, Toggle } from "@/components/ui/kit";
import { useMe } from "@/lib/me";
import { isValidPhone } from "../../shared/phone";

export default function Account() {
  const q = useAccount();
  const me = useMe();
  return (
    <div>
      <PageHeader eyebrow="You" title="My account" subtitle="Your phone number, the phones that get your alerts, and which chat groups can buzz you." />
      {q.isLoading && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      {q.data && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="space-y-5">
            <Reveal i={0}>
              <Card className="p-5">
                <div className="flex items-center gap-4">
                  <Avatar name={q.data.name} color={me.avatarColor} size={52} />
                  <div className="min-w-0">
                    <div className="font-display text-[24px] font-semibold leading-tight">{q.data.name}</div>
                    <div className="text-[12.5px] capitalize text-mute">{q.data.role} · {q.data.position}</div>
                  </div>
                </div>
                <div className="mt-4 rounded-[10px] bg-paper-2/70 px-3 py-2.5 text-[12.5px] text-mute">
                  <UserRound className="mr-1.5 inline size-3.5" /> You sign in with your full name: <span className="font-medium text-ink">{q.data.name}</span>
                  {q.data.email ? <> · {q.data.email}</> : null}
                </div>
              </Card>
            </Reveal>
            <Reveal i={1}>
              <PhoneCard phone={q.data.phone} />
            </Reveal>
          </div>
          <div className="space-y-5">
            <Reveal i={2}>
              <NotificationsCard />
            </Reveal>
            <Reveal i={3}>
              <Devices devices={q.data.devices} apps={q.data.apps} />
            </Reveal>
            <Reveal i={4}>
              <ChatAlerts groups={q.data.groups} />
            </Reveal>
          </div>
        </div>
      )}
    </div>
  );
}

function PhoneCard({ phone }: { phone: string | null }) {
  const save = useSetPhone();
  const [v, setV] = useState(phone ?? "");
  useEffect(() => setV(phone ?? ""), [phone]);
  const dirty = v.trim() !== (phone ?? "");
  const bad = v.trim().length > 0 && !isValidPhone(v);
  return (
    <Card>
      <CardHeader eyebrow="Contact" title="Mobile number" />
      <form
        className="space-y-3 px-5 pb-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!bad && dirty) save.mutate({ phone: v });
        }}
      >
        <Field label="Phone" hint="Shown to people in your chat groups and to your managers so they can call you about shifts.">
          <Input type="tel" inputMode="tel" autoComplete="tel" value={v} onChange={(e) => setV(e.target.value)} placeholder="0412 345 678" />
        </Field>
        {bad && <p className="text-[12px] text-cinnabar">That doesn't look like a phone number.</p>}
        {!phone && !dirty && <Pill tone="amber"><Phone className="size-3" /> Add your number so your team can reach you</Pill>}
        <div className="flex justify-end">
          <Button type="submit" size="sm" loading={save.isPending} disabled={!dirty || bad}>Save number</Button>
        </div>
      </form>
    </Card>
  );
}

type Device = NonNullable<ReturnType<typeof useAccount>["data"]>["devices"][number];
type AppDevice = NonNullable<ReturnType<typeof useAccount>["data"]>["apps"][number];

function Devices({ devices, apps }: { devices: Device[]; apps: AppDevice[] }) {
  const remove = useRemoveDevice();
  const removeApp = useRemoveAppDevice();
  const [here, setHere] = useState<string | null>(null);
  useEffect(() => {
    if (pushSupport() !== "ok") return;
    currentSubscription().then((s) => setHere(s?.endpoint ?? null)).catch(() => {});
  }, [devices]);
  return (
    <Card>
      <CardHeader eyebrow="Connected to your account" title="Phones & devices that get alerts" />
      <div className="px-5 pb-5">
        {devices.length === 0 && apps.length === 0 ? (
          <Empty icon={<Smartphone className="size-5" />} title="No phones connected yet" body="Open this page on your phone and tap “Turn on” above. Each phone or computer you turn on shows up here." />
        ) : (
          <div className="divide-y divide-line/70 rounded-[12px] border border-line">
            {apps.map((d) => (
              <div key={`app-${d.id}`} className="flex items-center gap-3 px-3 py-2.5">
                <span className="grid size-9 place-items-center rounded-full bg-cinnabar/10 text-cinnabar"><Smartphone className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[13px] font-medium">
                    {d.device ?? (d.platform === "ios" ? "iPhone" : "Android phone")}
                    <Pill tone="red" className="!py-0 text-[10.5px]">OT Group app</Pill>
                  </div>
                  <div className="text-[11.5px] text-mute">Connected {timeAgo(d.createdAt)}{d.lastUsedAt ? ` · last alert ${timeAgo(d.lastUsedAt)}` : ""}</div>
                </div>
                <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} loading={removeApp.isPending && removeApp.variables?.id === d.id} onClick={() => removeApp.mutate({ id: d.id })} aria-label="Disconnect phone" title="Disconnect" />
              </div>
            ))}
            {devices.map((d) => (
              <div key={d.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="grid size-9 place-items-center rounded-full bg-jade/10 text-jade"><Smartphone className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[13px] font-medium">
                    {d.device ?? "Device"}
                    {d.endpoint === here && <Pill tone="jade" className="!py-0 text-[10.5px]">This device</Pill>}
                  </div>
                  <div className="text-[11.5px] text-mute">Connected {timeAgo(d.createdAt)}{d.lastUsedAt ? ` · last alert ${timeAgo(d.lastUsedAt)}` : ""}</div>
                </div>
                <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} loading={remove.isPending && remove.variables?.id === d.id} onClick={() => remove.mutate({ id: d.id })} aria-label="Disconnect device" title="Disconnect" />
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

type G = NonNullable<ReturnType<typeof useAccount>["data"]>["groups"][number];

function ChatAlerts({ groups }: { groups: G[] }) {
  const mute = useSetGroupMute();
  return (
    <Card>
      <CardHeader eyebrow="Team Chat" title="Chat alerts" />
      <div className="px-5 pb-5">
        {groups.length === 0 ? (
          <Empty icon={<MessageCircle className="size-5" />} title="You're not in any chat groups yet" body="A manager adds you to groups. You'll get alerts for them automatically." />
        ) : (
          <div className="divide-y divide-line/70 rounded-[12px] border border-line">
            {groups.map((g) => (
              <div key={g.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="size-2.5 rounded-full" style={{ background: g.color }} />
                <Link href={`/chat?g=${g.id}`} className="min-w-0 flex-1 truncate text-[13px] font-medium hover:underline">{g.name}</Link>
                <span className="flex items-center gap-1 text-[11.5px] text-mute">
                  {g.muted ? <BellOff className="size-3" /> : <BellRing className="size-3 text-jade" />} {g.muted ? "Muted" : "Alerts on"}
                </span>
                <Toggle checked={!g.muted} disabled={mute.isPending && mute.variables?.groupId === g.id} onChange={(on) => mute.mutate({ groupId: g.id, muted: !on })} />
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
