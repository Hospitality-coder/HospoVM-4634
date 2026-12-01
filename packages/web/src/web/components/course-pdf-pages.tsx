import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type RenderTask } from "pdfjs-dist/legacy/build/pdf.mjs";
// Vite turns this module into a URL for a separate worker bundle.
// eslint-disable-next-line import/default
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { Button, Loading } from "./ui/kit";

GlobalWorkerOptions.workerSrc = worker;

export default function PdfPages({ src, title, attached, inline = false }: { src: string; title: string; attached: boolean; inline?: boolean }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const height = inline ? el.clientHeight : 0;
      setSize((previous) => previous.width === width && previous.height === height ? previous : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [inline]);

  useEffect(() => {
    let active = true;
    const task = getDocument({ url: src, useWasm: false, enableXfa: false });
    const timeout = window.setTimeout(() => { setError(true); void task.destroy().catch(() => {}); }, 20_000);
    void task.promise.then((loaded) => {
      if (active) setDoc(loaded);
    }, () => { if (active) setError(true); }).finally(() => window.clearTimeout(timeout));
    return () => { active = false; window.clearTimeout(timeout); void task.destroy().catch(() => {}); };
  }, [src, attempt]);

  useEffect(() => {
    const { width, height } = size;
    if (!doc || width < 32 || (inline && height < 32)) return;
    let active = true;
    let task: RenderTask | undefined;
    const surface = canvas.current;
    void doc.getPage(page).then(async (pdfPage) => {
      if (!active || !surface) return;
      const size = pdfPage.getViewport({ scale: 1 });
      const scale = Math.min((width - 24) / size.width, 1000 / size.width, (inline ? height - 24 : 7500) / size.height);
      const view = pdfPage.getViewport({ scale });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2, 4096 / view.height, Math.sqrt(8_000_000 / (view.width * view.height)));
      surface.width = Math.max(1, Math.floor(view.width * pixelRatio));
      surface.height = Math.max(1, Math.floor(view.height * pixelRatio));
      surface.style.width = `${Math.floor(view.width)}px`;
      task = pdfPage.render({ canvas: surface, viewport: view, transform: [pixelRatio, 0, 0, pixelRatio, 0, 0] });
      await task.promise;
      if (active) setVisible(true);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; task?.cancel(); };
  }, [doc, page, size, inline]);

  function go(n: number) {
    setVisible(false);
    setPage(n);
    viewport.current?.scrollTo(0, 0);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!inline && doc && !error && (
        <div className="flex shrink-0 items-center justify-center gap-3 border-b border-line bg-card px-3 py-1.5">
          <Button variant="secondary" className="min-h-11" disabled={page <= 1} aria-label="Previous page" onClick={() => go(page - 1)}><ChevronLeft className="size-4" /></Button>
          <span aria-live="polite" className="text-[13px] font-medium">Page {page} of {doc.numPages}</span>
          <Button variant="secondary" className="min-h-11" disabled={page >= doc.numPages} aria-label="Next page" onClick={() => go(page + 1)}><ChevronRight className="size-4" /></Button>
        </div>
      )}
      <div ref={viewport} className={inline ? "grid min-h-0 flex-1 place-items-center overflow-hidden" : "min-h-0 flex-1 overflow-auto overscroll-contain bg-paper-2"}>
        {error ? (
          <div role="alert" className="mx-auto max-w-md space-y-3 p-6 text-center">
            <p className="font-semibold">Couldn’t display this PDF.</p>
            <p className="text-[13px] text-mute">{inline ? "Try again or choose Expand for the full viewer and more options." : attached ? "Try again, or go back to the module and ask your course editor to check the file." : "The file host may block in-app access. Ask your course editor to attach a PDF copy."}</p>
            <Button variant="secondary" onClick={() => { setError(false); setVisible(false); setDoc(null); setPage(1); setAttempt((value) => value + 1); }}>Try again</Button>
          </div>
        ) : (
          <>
            {!visible && <Loading label="Loading PDF page…" />}
            <canvas ref={canvas} aria-label={`${title}, page ${page}`} className={`mx-auto my-3 max-w-full bg-white shadow-sm ${visible ? "block" : "hidden"}`}>{title}, page {page}</canvas>
          </>
        )}
      </div>
    </div>
  );
}
