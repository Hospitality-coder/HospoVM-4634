import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, BellRing, FileText, Hash, Lock, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useSopChannels, useSopDocs, useSaveChannel, useDeleteChannel, useSaveDoc, useDeleteDoc, useLocateDoc, useMarkDocSeen } from "@/queries/hub";
import { NotifyModal } from "@/components/sop-notify";
import { toast } from "@/lib/toast";
import { errMsg } from "@/lib/api";
import { iconFor, ICON_KEYS } from "@/lib/icons";
import { shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button, Card, Empty, ErrorNote, Field, Input, Loading, Modal, PageHeader, Pill, Reveal, Textarea, Toggle } from "@/components/ui/kit";
import { Prose } from "@/components/media";

type Ch = NonNullable<ReturnType<typeof useSopChannels>["data"]>["channels"][number];
type Doc = NonNullable<ReturnType<typeof useSopDocs>["data"]>[number];

export default function Procedures() {
  const ch = useSopChannels();
  const [channelId, setChannelId] = useState<number | null>(null);
  const [docId, setDocId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [editCh, setEditCh] = useState<Ch | "new" | null>(null);
  const [editDoc, setEditDoc] = useState<Doc | "new" | null>(null);
  const [notifyOf, setNotifyOf] = useState<Doc | null>(null);
  const docs = useSopDocs(channelId);
  const seen = useMarkDocSeen();

  // Notification links open /procedures?doc=<id> straight on the procedure.
  const [linkDoc] = useState(() => Number(new URLSearchParams(window.location.search).get("doc")) || null);
  const located = useLocateDoc(linkDoc);
  useEffect(() => {
    if (located.data) {
      setChannelId(located.data.channelId);
      setDocId(located.data.docId);
      window.history.replaceState(null, "", window.location.pathname);
    }
    if (located.error) {
      toast(errMsg(located.error), "err");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [located.data, located.error]);

  useEffect(() => {
    // A link that resolves picks the channel itself (effect above), so only fall back when it fails.
    if (linkDoc && !located.error) return;
    if (channelId == null && ch.data?.channels.length && window.innerWidth >= 1024) setChannelId(ch.data.channels[0].id);
  }, [ch.data, channelId, linkDoc, located.error]);

  const channel = ch.data?.channels.find((c) => c.id === channelId) ?? null;
  const list = useMemo(() => (docs.data ?? []).filter((d) => !search || `${d.title} ${d.body}`.toLowerCase().includes(search.toLowerCase())), [docs.data, search]);
  const doc = docs.data?.find((d) => d.id === docId) ?? null;
  const canEdit = !!ch.data?.canEdit;

  // Opening a procedure clears its "New" badge.
  const seenRef = useRef<number | null>(null);
  useEffect(() => {
    if (doc?.isNew && seenRef.current !== doc.id) {
      seenRef.current = doc.id;
      seen.mutate({ docId: doc.id });
    }
  }, [doc, seen]);

  return (
    <div>
      <PageHeader
        eyebrow="Communication"
        title="Procedures"
        subtitle="How we do things — organised into channels, searchable from the floor."
        actions={canEdit && <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setEditCh("new")}>New channel</Button>}
      />
      {ch.isLoading && <Loading />}
      {ch.error && <ErrorNote error={ch.error} />}
      {ch.data && (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
          <Card className={cn("h-fit p-2", channelId != null && "hidden lg:block")}>
            {ch.data.channels.map((c) => {
              const Icon = iconFor(c.icon);
              return (
                <button
                  key={c.id}
                  onClick={() => { setChannelId(c.id); setDocId(null); }}
                  className={cn("group flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left transition", c.id === channelId ? "bg-ink text-[#f3ebdf]" : "hover:bg-paper-2")}
                >
                  <Icon className={cn("size-4 shrink-0", c.id === channelId ? "text-gold" : "text-mute")} />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{c.name}</span>
                  {c.managersOnly && <Lock className="size-3 opacity-60" />}
                  {c.unread > 0 && <span className="rounded-full bg-cinnabar px-1.5 text-[10.5px] font-semibold text-white tnum" title={`${c.unread} new`}>{c.unread} new</span>}
                  <span className="text-[11px] opacity-60">{c.docs}</span>
                </button>
              );
            })}
            {ch.data.channels.length === 0 && <p className="p-3 text-[12.5px] text-mute">No channels yet.</p>}
          </Card>

          {channel && (
            <Reveal key={channel.id}>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <button onClick={() => { setChannelId(null); setDocId(null); }} className="mb-2 flex items-center gap-1 text-[12px] text-mute lg:hidden"><ArrowLeft className="size-3.5" /> Channels</button>
                  <div className="flex items-center gap-2">
                    <Hash className="size-5 text-gold" />
                    <h2 className="font-display text-[28px] leading-none font-semibold">{channel.name}</h2>
                    {channel.managersOnly && <Pill tone="gold"><Lock className="size-3" /> Managers</Pill>}
                  </div>
                  {channel.description && <p className="mt-1 text-[12.5px] text-mute">{channel.description}</p>}
                </div>
                <div className="flex gap-2">
                  {canEdit && <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEditCh(channel)}>Channel</Button>}
                  {canEdit && <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setEditDoc("new")}>New procedure</Button>}
                </div>
              </div>
              {doc ? (
                <Card className="p-5 md:p-7">
                  <button onClick={() => setDocId(null)} className="mb-3 flex items-center gap-1 text-[12px] text-mute hover:text-ink"><ArrowLeft className="size-3.5" /> All in #{channel.name}</button>
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                      {doc.isNew && <Pill tone="red" className="mb-1.5">New for you</Pill>}
                      <h3 className="font-display text-[30px] leading-tight font-semibold">{doc.title}</h3>
                      <div className="mt-1 text-[12px] text-mute">Updated {shortDate(doc.updatedAt)}{doc.author ? ` by ${doc.author}` : ""}</div>
                    </div>
                    {canEdit && (
                      <div className="flex shrink-0 flex-wrap justify-end gap-2">
                        <Button size="sm" icon={<BellRing className="size-3.5" />} onClick={() => setNotifyOf(doc)}>Notify staff</Button>
                        <Button size="sm" variant="secondary" icon={<Pencil className="size-3.5" />} onClick={() => setEditDoc(doc)}>Edit</Button>
                      </div>
                    )}
                  </div>
                  <Prose text={doc.body} />
                </Card>
              ) : (
                <>
                  <div className="relative mb-3 w-full sm:w-72">
                    <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search #${channel.name}`} className="pl-9" />
                  </div>
                  {docs.isLoading && <Loading />}
                  {docs.error && <ErrorNote error={docs.error} />}
                  {docs.data && list.length === 0 && <Card><Empty icon={<FileText className="size-5" />} title="No procedures here yet" /></Card>}
                  <div className="grid gap-3 md:grid-cols-2">
                    {list.map((d, i) => (
                      <Reveal key={d.id} i={i}>
                        <button onClick={() => setDocId(d.id)} aria-label={d.title} className="block h-full w-full text-left">
                          <Card className="h-full p-4 transition hover:border-gold/60">
                            <div className="flex items-start gap-3">
                              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-gold-soft text-[#7d5f26]"><FileText className="size-4" /></span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start gap-2 text-[14px] font-semibold">
                                  <span className="min-w-0 flex-1">{d.title}</span>
                                  {d.isNew && <Pill tone="red" className="shrink-0">New</Pill>}
                                </div>
                                <p className="mt-1 line-clamp-2 text-[12px] text-mute">{d.body.replace(/\n+/g, " ")}</p>
                                <div className="mt-2 text-[11px] text-mute/80">Updated {shortDate(d.updatedAt)}</div>
                              </div>
                            </div>
                          </Card>
                        </button>
                      </Reveal>
                    ))}
                  </div>
                </>
              )}
            </Reveal>
          )}
        </div>
      )}
      {editCh && <ChannelModal ch={editCh === "new" ? null : editCh} onClose={() => setEditCh(null)} onDeleted={() => setChannelId(null)} />}
      {notifyOf && <NotifyModal doc={notifyOf} onClose={() => setNotifyOf(null)} />}
      {editDoc && channelId && <DocModal doc={editDoc === "new" ? null : editDoc} channelId={channelId} onClose={() => setEditDoc(null)} onDeleted={() => setDocId(null)} />}
    </div>
  );
}

function ChannelModal({ ch, onClose, onDeleted }: { ch: Ch | null; onClose: () => void; onDeleted: () => void }) {
  const save = useSaveChannel();
  const del = useDeleteChannel();
  const [name, setName] = useState(ch?.name ?? "");
  const [description, setDescription] = useState(ch?.description ?? "");
  const [icon, setIcon] = useState(ch?.icon ?? "book");
  const [managersOnly, setManagersOnly] = useState(ch?.managersOnly ?? false);
  return (
    <Modal
      open
      onClose={onClose}
      eyebrow="Procedures"
      title={ch ? "Edit channel" : "New channel"}
      footer={
        <>
          {ch && <Button variant="danger" className="mr-auto" icon={<Trash2 className="size-4" />} loading={del.isPending} onClick={() => del.mutate({ id: ch.id }, { onSuccess: () => { onDeleted(); onClose(); } })}>Delete</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={!name} onClick={() => save.mutate({ id: ch?.id, name, description: description || null, icon, managersOnly }, { onSuccess: onClose })}>Save</Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Kitchen" /></Field>
        <Field label="Description"><Input value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="Icon">
          <div className="flex flex-wrap gap-1.5">
            {ICON_KEYS.map((k) => {
              const I = iconFor(k);
              return (
                <button key={k} onClick={() => setIcon(k)} className={cn("grid size-9 place-items-center rounded-[9px] border", icon === k ? "border-ink bg-ink text-gold" : "border-line text-mute hover:border-ink/40")} aria-label={k}>
                  <I className="size-4" />
                </button>
              );
            })}
          </div>
        </Field>
        <div className="flex items-center justify-between rounded-[10px] border border-line px-3 py-2.5 text-[13px]">Managers only <Toggle checked={managersOnly} onChange={setManagersOnly} /></div>
      </div>
    </Modal>
  );
}

function DocModal({ doc, channelId, onClose, onDeleted }: { doc: Doc | null; channelId: number; onClose: () => void; onDeleted: () => void }) {
  const save = useSaveDoc();
  const del = useDeleteDoc();
  const [title, setTitle] = useState(doc?.title ?? "");
  const [body, setBody] = useState(doc?.body ?? "");
  return (
    <Modal
      open
      wide
      onClose={onClose}
      eyebrow="Procedure"
      title={doc ? "Edit procedure" : "New procedure"}
      footer={
        <>
          {doc && <Button variant="danger" className="mr-auto" icon={<Trash2 className="size-4" />} loading={del.isPending} onClick={() => del.mutate({ id: doc.id }, { onSuccess: () => { onDeleted(); onClose(); } })}>Delete</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={!title || !body} onClick={() => save.mutate({ id: doc?.id, channelId: doc?.channelId ?? channelId, title, body }, { onSuccess: onClose })}>Save</Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Closing the dumpling station" /></Field>
        <Field label="Steps" hint="Number each step (1. 2. 3.) or use “- ” bullets. Blank line between sections."><Textarea value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[260px]" /></Field>
      </div>
    </Modal>
  );
}
