import { DocumentButton, type CourseDocument } from "./course-document";
import { drivePreview } from "../../shared/drive-file";
import { ExternalLink, FileText, Film, HardDrive } from "lucide-react";

/** Turns YouTube / Vimeo / Drive links into embeddable URLs. */
export function embedUrl(url: string): { kind: "iframe" | "video"; src: string } {
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,})/);
  if (yt) return { kind: "iframe", src: `https://www.youtube.com/embed/${yt[1]}` };
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return { kind: "iframe", src: `https://player.vimeo.com/video/${vimeo[1]}` };
  const drive = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (drive) return { kind: "iframe", src: `https://drive.google.com/file/d/${drive[1]}/preview` };
  return { kind: "video", src: url };
}

export function VideoEmbed({ url }: { url: string }) {
  const e = embedUrl(url);
  return (
    <div className="aspect-video overflow-hidden rounded-[12px] bg-ink">
      {e.kind === "iframe" ? (
        <iframe src={e.src} className="size-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture" allowFullScreen title="Video" />
      ) : (
        <video src={e.src} controls aria-label="Video" className="size-full">
          <track kind="captions" />
        </video>
      )}
    </div>
  );
}

export function LinkList({ links }: { links: { label: string; url: string }[] }) {
  if (!links?.length) return null;
  return (
    <div className="space-y-2">
      {links.map((l, i) => {
        const Icon = /drive\.google|docs\.google/.test(l.url) ? HardDrive : /\.pdf($|\?)/i.test(l.url) ? FileText : /youtu|vimeo|\.mp4/.test(l.url) ? Film : ExternalLink;
        return (
          <a key={i} href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-[10px] border border-line bg-white/60 px-3 py-2.5 text-[13px] transition hover:border-gold">
            <span className="grid size-8 place-items-center rounded-md bg-gold-soft text-[#7d5f26]">
              <Icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1 truncate font-medium">{l.label || l.url}</span>
            <ExternalLink className="size-3.5 text-mute" />
          </a>
        );
      })}
    </div>
  );
}

function courseLink(raw: string) {
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  const google = url.hostname === "drive.google.com" || url.hostname === "docs.google.com";
  const pdf = /\.pdf\/?$/i.test(url.pathname);
  if (google && /\/preview\/?$/.test(url.pathname)) {
    url.pathname = url.pathname.replace(/\/preview\/?$/, url.hostname === "drive.google.com" ? "/view" : "/edit");
  }
  return { url, google, pdf };
}

function inlineDocument(raw: string, title?: string): CourseDocument | null {
  const link = courseLink(raw);
  if (!link) return null;
  const preview = drivePreview(link.url.href);
  if (preview) return { src: preview, original: link.url.href, title: title ?? "Google Drive file", kind: "drive" };
  if (!link.google && link.pdf) {
    return { src: link.url.href, original: link.url.href, title: title ?? "PDF", kind: "pdf" };
  }
  return null;
}

export function CoursePdf({ pdf, onOpen }: { pdf: { name: string; url: string }; onOpen: (file: CourseDocument) => void }) {
  return (
    <section aria-label="Course PDF" className="space-y-2">
      <div className="eyebrow">Course PDF · No Google sign-in</div>
      <DocumentButton title={`Open PDF: ${pdf.name}`} onClick={() => onOpen({ title: pdf.name, src: pdf.url, kind: "attached" })} />
    </section>
  );
}

export function CourseResource({ url, onOpen }: { url: string; onOpen: (file: CourseDocument) => void }) {
  const link = courseLink(url);
  if (!link) return <p className="text-[13px] text-mute">This resource link isn’t valid. Ask your course manager for an updated link.</p>;
  if (!link.google && !link.pdf && (embedUrl(link.url.href).kind === "iframe" || /\.(?:mp4|webm|ogv|mov|m4v)$/i.test(link.url.pathname))) {
    return <VideoEmbed url={link.url.href} />;
  }
  const preview = inlineDocument(url);
  if (preview) return <DocumentButton title={`Preview ${preview.title}`} onClick={() => onOpen(preview)} />;
  const label = link.google ? "Open in Google Drive" : link.pdf ? "Open PDF" : "Open course resource";
  return <LinkList links={[{ label, url: link.url.href }]} />;
}

const courseUrlPattern = /\[([^\]\n]+)\]\((https?:\/\/[^\s)<>]+)\)|(https?:\/\/[^\s<>"']+)/gi;
const matchedUrl = (namedUrl: string | undefined, bareUrl: string) => namedUrl ?? bareUrl.replace(/[.,!?;:)\]}]+$/, "");

function courseText(text: string, onOpen: (file: CourseDocument) => void) {
  // Accept pasted URLs and labelled Markdown links without rendering arbitrary HTML.
  const parts = [];
  let cursor = 0;
  for (const match of text.matchAll(courseUrlPattern)) {
    const [token, label, namedUrl, bareUrl] = match;
    const raw = matchedUrl(namedUrl, bareUrl);
    const link = courseLink(raw);
    if (!link) continue;
    parts.push(text.slice(cursor, match.index));
    const doc = inlineDocument(raw, label);
    if (doc) {
      parts.push(<button key={match.index} type="button" onClick={() => onOpen(doc)} className="break-all text-left font-medium text-cinnabar underline">{label ?? `Preview ${doc.title}`}</button>);
    } else {
      parts.push(<a key={match.index} href={link.url.href} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-cinnabar underline">{label ?? (link.google ? "Open in Google Drive" : link.pdf ? "Open PDF" : raw)}<span className="sr-only"> (opens in a separate tab)</span></a>);
    }
    if (bareUrl) parts.push(token.slice(raw.length));
    cursor = match.index + token.length;
  }
  parts.push(text.slice(cursor));
  return parts;
}

/** Very small text formatter: paragraphs and "- " bullets. */
export function Prose({ text, onOpenCourseDocument }: { text: string; onOpenCourseDocument?: (file: CourseDocument) => void }) {
  const body = (value: string) => onOpenCourseDocument ? courseText(value, onOpenCourseDocument) : value;
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-3 text-[13.5px] leading-relaxed text-ink/85">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{body(l.replace(/^\s*[-•*]\s+/, ""))}</li>)}
            </ul>
          );
        }
        if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
          return (
            <ol key={i} className="list-decimal space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{body(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>)}
            </ol>
          );
        }
        return <p key={i} className="whitespace-pre-line">{body(b)}</p>;
      })}
    </div>
  );
}
