import { useEffect, useRef, useState } from "react";
import { BellRing, Eye, ImagePlus, Megaphone, Pencil, Pin, Plus, Trash2 } from "lucide-react";
import { AttachButton, AttachmentTray, AttachmentView, VoiceRecorder, useAttachments } from "@/components/attachments";
import { useAnnouncements, useMarkRead, useReaders, useSaveAnnouncement, useRemoveAnnouncement } from "@/queries/hub";
import { useVenue } from "@/lib/venue";
import { useMe } from "@/lib/me";
import { dateTime, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { Button, Card, Empty, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Progress, Reveal, Select, Textarea, Toggle } from "@/components/ui/kit";
import { Prose } from "@/components/media";
import { NotificationsCard } from "@/components/notifications";

type Ann = NonNullable<ReturnType<typeof useAnnouncements>["data"]>["items"][number];

export default function Announcements() {
  const q = useAnnouncements();
  const mark = useMarkRead();
  const { venues } = useVenue();
  const [editing, setEditing] = useState<Ann | "new" | null>(null);
  const [readersOf, setReadersOf] = useState<Ann | null>(null);
  const marked = useRef(false);

  useEffect(() => {
    if (!q.data || marked.current) return;
    const unread = q.data.items.filter((a) => !a.read).map((a) => a.id);
    marked.current = true;
    if (unread.length) mark.mutate({ ids: unread });
  }, [q.data, mark]);

  useEffect(() => {
    if (q.data && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [q.data]);

  const vName = (id: number | null) => (id ? (venues.find((v) => v.id === id)?.shortName ?? "Venue") : "Whole group");

  return (
    <div>
      <PageHeader
        eyebrow="Communication"
        title="Announcements"
        subtitle="Updates from management — read receipts show who's seen what."
        actions={q.data?.canEdit && <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>New announcement</Button>}
      />
      <div className="mx-auto mb-5 max-w-3xl"><NotificationsCard /></div>
      {q.isLoading && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      {q.data && q.data.items.length === 0 && <Card><Empty icon={<Megaphone className="size-5" />} title="No announcements yet" /></Card>}
      <div className="mx-auto max-w-3xl space-y-4">
        {q.data?.items.map((a, i) => (
          <Reveal key={a.id} i={i}>
            <Card id={`a${a.id}`} className={cn("relative scroll-mt-20 overflow-hidden p-5 md:p-6", a.pinned && "border-gold/50")}>
              {a.pinned && <div className="absolute inset-y-0 left-0 w-1 bg-gold" />}
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                {a.pinned && <Pill tone="gold"><Pin className="size-3" /> Pinned</Pill>}
                <Pill tone={a.venueId && venues.find((v) => v.id === a.venueId)?.brand === "davids" ? "navy" : "mute"}>{vName(a.venueId)}</Pill>
                {!a.read && <Pill tone="red">New</Pill>}
                <span className="ml-auto text-[11.5px] text-mute" title={dateTime(a.createdAt)}>{a.author ?? "Management"} · {timeAgo(a.createdAt)}</span>
              </div>
              <h2 className="font-display mb-2 text-[26px] leading-tight font-semibold">{a.title}</h2>
              {a.body && <Prose text={a.body} />}
              {a.attachments?.length > 0 && <AttachmentView items={a.attachments} className={a.body ? "mt-4" : ""} maxImageHeight={420} />}
              {q.data.canEdit && (
                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-3">
                  <button onClick={() => setReadersOf(a)} className="flex flex-1 items-center gap-2 text-[12px] text-mute hover:text-ink">
                    <Eye className="size-3.5" /> Read by {a.readCount}/{a.audience}
                    <Progress value={a.audience ? ((a.readCount ?? 0) / a.audience) * 100 : 0} className="max-w-32" color="var(--jade)" />
                  </button>
                  <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(a)}>Edit</Button>
                </div>
              )}
            </Card>
          </Reveal>
        ))}
      </div>
      {editing && <AnnModal ann={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {readersOf && <ReadersModal ann={readersOf} onClose={() => setReadersOf(null)} />}
    </div>
  );
}

function AnnModal({ ann, onClose }: { ann: Ann | null; onClose: () => void }) {
  const me = useMe();
  const { venues } = useVenue();
  const save = useSaveAnnouncement();
  const del = useRemoveAnnouncement();
  const [title, setTitle] = useState(ann?.title ?? "");
  const [body, setBody] = useState(ann?.body ?? "");
  const [venueId, setVenueId] = useState<number>(ann?.venueId ?? (me.role === "admin" ? 0 : (venues[0]?.id ?? 0)));
  const [pinned, setPinned] = useState(ann?.pinned ?? false);
  const files = useAttachments("announcement", ann?.attachments ?? []);
  const [recording, setRecording] = useState(false);
  const canSave = !!title.trim() && (!!body.trim() || files.count > 0) && !files.busy && !files.hasErrors && !recording;
  return (
    <Modal
      open
      wide
      onClose={onClose}
      eyebrow="Announcement"
      title={ann ? "Edit announcement" : "New announcement"}
      footer={
        <>
          {ann && <Button variant="danger" className="mr-auto" icon={<Trash2 className="size-4" />} loading={del.isPending} onClick={() => del.mutate({ id: ann.id }, { onSuccess: onClose })}>Delete</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={!canSave} onClick={() =>
              save.mutate(
                { id: ann?.id, title, body, venueId: venueId || null, pinned, attachments: files.payload },
                {
                  onSuccess: (r) => {
                    if (r.notified) toast(r.notified.devices ? `Posted — notification sent to ${r.notified.devices} device${r.notified.devices === 1 ? "" : "s"}` : "Posted — nobody in this audience has notifications on yet");
                    else toast("Announcement saved");
                    onClose();
                  },
                },
              )
            }>
            {ann ? "Save" : "Post"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Message" hint="Blank line = new paragraph. “- ” for bullet points."><Textarea value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[180px]" /></Field>
        <div>
          <p className="mb-1.5 text-[12px] font-medium text-ink/80">Photos, video &amp; voice note <span className="font-normal text-mute">— up to 6 photos, 1 video and 1 voice note</span></p>
          <AttachmentTray state={files} className="mb-2" />
          <div className="flex flex-wrap items-center gap-2">
            {!recording && <AttachButton state={files} label="Add photos, a video or audio" icon={<ImagePlus className="size-4" />}>Add photos / video</AttachButton>}
            <VoiceRecorder state={files} onRecordingChange={setRecording} />
            {!recording && <span className="text-[11.5px] text-mute">Tap the mic to record a voice note</span>}
          </div>
          {files.busy && <p className="mt-1.5 text-[11.5px] text-mute">Uploading… you can post once it finishes.</p>}
          {files.hasErrors && <p className="mt-1.5 text-[11.5px] text-cinnabar">Remove the failed file to continue.</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Audience">
            <Select value={venueId} onChange={(e) => setVenueId(Number(e.target.value))}>
              {me.role === "admin" && <option value={0}>Whole group</option>}
              {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </Select>
          </Field>
          <Field label="Pin to top"><div className="flex h-9 items-center"><Toggle checked={pinned} onChange={setPinned} /></div></Field>
        </div>
        {!ann && (
          <p className="flex items-start gap-2 rounded-[10px] bg-paper-2 px-3 py-2.5 text-[12.5px] text-mute">
            <BellRing className="mt-0.5 size-3.5 shrink-0 text-cinnabar" />
            Posting sends a phone notification to everyone in this audience who has notifications turned on.
          </p>
        )}
      </div>
    </Modal>
  );
}

function ReadersModal({ ann, onClose }: { ann: Ann; onClose: () => void }) {
  const q = useReaders(ann.id);
  return (
    <Modal open onClose={onClose} eyebrow="Read receipts" title={ann.title}>
      {q.isLoading && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      {q.data && q.data.length === 0 && <p className="text-[13px] text-mute">No one has opened this yet.</p>}
      <div className="space-y-1">
        {q.data?.map((r, i) => (
          <div key={i} className="flex items-center justify-between rounded-[8px] px-2 py-2 text-[13px] hover:bg-paper-2">
            <span className="font-medium">{r.name}</span>
            <span className="text-[12px] text-mute">{dateTime(r.readAt)}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-mute">{(ann.audience ?? 0) - (q.data?.length ?? 0)} still to read.</p>
    </Modal>
  );
}
