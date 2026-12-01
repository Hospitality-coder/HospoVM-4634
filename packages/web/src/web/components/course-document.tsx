import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, FileText } from "lucide-react";
import { Button, Loading } from "./ui/kit";

function PdfContent({ file }: { file: CourseDocument }) {
  const [loaded, setLoaded] = useState<typeof import("./course-pdf-pages") | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void import("./course-pdf-pages").then((module) => { if (active) setLoaded(module); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  if (failed) return <p role="alert" className="p-6 text-center text-[13px] text-mute">The PDF viewer didn’t load. Go back to the module and try again.</p>;
  if (!loaded) return <Loading label="Loading PDF viewer…" />;
  return <loaded.default src={file.src} title={file.title} attached={file.kind === "attached"} />;
}

export type CourseDocument = { title: string; src: string; kind: "attached" | "pdf" | "drive"; original?: string };

export function DocumentButton({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-11 w-full items-center gap-3 rounded-[10px] border border-line bg-white/60 px-3 text-left text-[13px] font-semibold transition hover:border-gold">
      <FileText aria-hidden="true" className="size-4 shrink-0 text-mute" /> <span className="min-w-0 break-words">{title}</span>
    </button>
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
          <iframe src={file.src} title={`Preview: ${file.title}`} referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin" className="min-h-0 w-full flex-1 bg-white" />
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
