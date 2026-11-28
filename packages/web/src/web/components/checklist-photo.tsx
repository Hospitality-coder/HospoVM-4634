import { useEffect, useRef, useState } from "react";
import { Camera, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/kit";
import { prepareProofPhoto, readPhoto, writePhoto } from "@/lib/checklist-photos";

export function ChecklistPhoto({ photoKey, task, locked }: { photoKey: string; task: string; locked: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [url, setUrl] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    void readPhoto(photoKey).then((p) => { if (current) setPhoto(p ?? null); }).catch(() => { if (current) setError("Local photo storage isn’t available."); });
    return () => { current = false; };
  }, [photoKey]);
  useEffect(() => {
    if (!photo || !show) return;
    const href = URL.createObjectURL(photo);
    setUrl(href);
    return () => URL.revokeObjectURL(href);
  }, [photo, show]);

  async function change(file: File | null) {
    setBusy(true); setError("");
    try {
      const blob = file ? await prepareProofPhoto(file) : null;
      try { await writePhoto(photoKey, blob); }
      catch { throw new Error("Couldn’t update device storage. Check available space and try again."); }
      setPhoto(blob); setShow(!!blob);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn’t save the photo."); }
    finally { setBusy(false); }
  }

  if (locked && !photo && !error) return null;
  return <div className="border-t border-line/70 px-3 py-1.5">
    <div className="flex flex-wrap items-center gap-x-2">
      {!locked && <><input ref={input} type="file" hidden accept="image/*" capture="environment" aria-label={`Proof photo for ${task}`} onChange={(e) => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (file) void change(file); }} />
        <Button size="sm" variant="ghost" disabled={busy} icon={<Camera className="size-3.5" />} onClick={() => input.current?.click()}>{busy ? "Saving photo…" : photo ? "Replace photo" : "Snap photo"}</Button></>}
      {photo && <Button size="sm" variant="ghost" icon={<ImageIcon className="size-3.5" />} onClick={() => setShow(!show)}>{show ? "Hide photo" : "View saved photo"}</Button>}
      {photo && !locked && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void change(null)}>Remove photo</Button>}
      {photo && <output className="text-[11px] text-jade">Saved on this device</output>}
    </div>
    {show && photo && url && <img src={url} alt={`Proof of ${task}`} className="mb-2 max-h-52 max-w-full rounded-[8px] object-contain" />}
    {error && <p role="alert" className="py-1 text-[12px] text-cinnabar">{error}</p>}
  </div>;
}
