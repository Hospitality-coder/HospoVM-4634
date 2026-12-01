import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, FileText, Maximize2 } from "lucide-react";
import { Button, Loading } from "./ui/kit";

function PdfContent({ file, inline = false }: { file: CourseDocument; inline?: boolean }) {
  const [loaded, setLoaded] = useState<typeof import("./course-pdf-pages") | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void import("./course-pdf-pages").then((module) => { if (active) setLoaded(module); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  if (failed) return <p role="alert" className="p-6 text-center text-[13px] text-mute">{inline ? "The PDF preview didn’t load. Try Expand to open the full viewer." : "The PDF viewer didn’t load. Go back to the module and try again."}</p>;
  if (!loaded) return <Loading label={inline ? "Loading PDF preview…" : "Loading PDF viewer…"} />;
  return <loaded.default src={file.src} title={file.title} attached={file.kind === "attached"} inline={inline} />;
}

export type CourseDocument = { title: string; src: string; kind: "attached" | "pdf" | "drive"; original?: string };

function DriveFrame({ file, inline = false }: { file: CourseDocument; inline?: boolean }) {
  return <iframe src={file.src} title={`Preview: ${file.title}`} referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin" loading={inline ? "lazy" : undefined} className={inline ? "size-full bg-white" : "min-h-0 w-full flex-1 bg-white"} />;
}

export function CourseDocumentPreview({ file, onOpen }: { file: CourseDocument; onOpen: (file: CourseDocument) => void }) {
  const heading = useId();
  const frame = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const drive = file.kind === "drive";
  useEffect(() => {
    const el = frame.current;
    if (!el || drive) return;
    if (typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { setNear(true); observer.disconnect(); }
    }, { rootMargin: "240px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [drive]);

  return (
    <section aria-labelledby={heading} className="min-w-0 overflow-hidden rounded-[12px] border border-line bg-card">
      <div className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-[8px] bg-gold-soft text-[#7d5f26]"><FileText aria-hidden="true" className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <h3 id={heading} className="break-words text-[13px] leading-snug font-semibold text-ink">{file.title}</h3>
          <p className="mt-0.5 text-[11.5px] text-mute">{drive ? "Google Drive preview" : file.kind === "attached" ? "PDF · First page · No Google sign-in" : "PDF · First page"}</p>
        </div>
        <Button variant="secondary" className="min-h-11 shrink-0" aria-label={`Expand ${file.title}`} icon={<Maximize2 className="size-3.5" aria-hidden="true" />} onClick={() => onOpen(file)}>Expand</Button>
      </div>
      <div ref={frame} className="flex h-[clamp(16rem,54svh,30rem)] min-w-0 flex-col justify-center overflow-hidden border-t border-line bg-paper-2">
        {drive ? (
          <div inert className="pointer-events-none size-full"><DriveFrame file={file} inline /></div>
        ) : near ? <PdfContent file={file} inline /> : <p className="p-4 text-center text-[13px] text-mute">PDF preview loads as you scroll.</p>}
      </div>
      {drive && <p className="border-t border-line px-3 py-2 text-[12px] text-mute sm:px-4">Use Expand to browse the file. If Google blocks the preview, ask your course editor to attach a PDF copy.</p>}
    </section>
  );
}

export function CourseDocumentViewer({ file, onClose }: { file: CourseDocument; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [copy, setCopy] = useState<"idle" | "copied" | "manual">("idle");
  useEffect(() => {
    const el = dialog.current;
    const previous = document.activeElement;
    const y = window.scrollY;
    const overflow = document.body.style.overflow;
    el?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el?.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
      window.scrollTo({ top: y, behavior: "instant" });
    };
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={heading} onCancel={(event) => { event.preventDefault(); onClose(); }} className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none border-0 bg-paper p-0 text-ink">
      <div className="flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <header className="shrink-0 border-b border-line bg-card px-3 py-2 sm:px-6">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1">
            <Button variant="secondary" className="min-h-11 shrink-0" icon={<ArrowLeft className="size-4" />} onClick={onClose}>Back to module</Button>
            <h2 id={heading} className="min-w-0 flex-1 truncate text-[14px] font-semibold" title={file.title}>{file.title}</h2>
          </div>
        </header>
        {file.kind === "drive" ? (
          <DriveFrame file={file} />
        ) : (
          <PdfContent file={file} />
        )}
        {file.original && (
          <div className="shrink-0 border-t border-line bg-card px-3 py-2.5 text-[12px] text-mute sm:px-6">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1">
              <p className="flex-1">If the preview is blocked, ask your course editor to attach a PDF copy, or copy the link to open in your browser.</p>
              <button type="button" className="min-h-9 font-semibold text-cinnabar underline" onClick={async () => {
                try { await navigator.clipboard.writeText(file.original!); setCopy("copied"); } catch { setCopy("manual"); }
              }}>Copy original link</button>
              {copy === "copied" && <output>Copied</output>}
              {copy === "manual" && <input aria-label="Original link" className="w-full rounded border border-line bg-white px-2 py-1" value={file.original} readOnly onFocus={(e) => e.target.select()} />}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
