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

/** Very small text formatter: paragraphs and "- " bullets. */
export function Prose({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-3 text-[13.5px] leading-relaxed text-ink/85">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{l.replace(/^\s*[-•*]\s+/, "")}</li>)}
            </ul>
          );
        }
        if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
          return (
            <ol key={i} className="list-decimal space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{l.replace(/^\s*\d+[.)]\s+/, "")}</li>)}
            </ol>
          );
        }
        return <p key={i} className="whitespace-pre-line">{b}</p>;
      })}
    </div>
  );
}
