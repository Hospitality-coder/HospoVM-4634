import { ORPCError } from "@orpc/server";
import { z } from "zod";
import { PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { driveFile } from "../../shared/drive-file";
import { MAX_SIZE } from "./attachments";
import { s3 } from "./s3";

export const coursePdfChange = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("upload"), file: z.file().min(1).max(MAX_SIZE.pdf) }),
  z.object({ kind: z.literal("drive"), url: z.string().trim().max(2048) }),
  z.object({ kind: z.literal("remove") }),
]);

const tooLarge = () => new ORPCError("BAD_REQUEST", { message: "Course PDFs can be up to 20 MB." });
const unavailable = () => new ORPCError("BAD_REQUEST", {
  message: "Drive didn’t return a downloadable PDF without sign-in. If you’re allowed to download it, download the PDF and use Upload PDF instead.",
});

/** Use only Google file endpoints. Never fetch the editor-supplied URL directly. */
async function downloadDrive(raw: string) {
  const file = driveFile(raw);
  if (!file) throw new ORPCError("BAD_REQUEST", { message: "Paste a Google Drive PDF file link, not a folder or a Google Docs link." });
  let url = new URL("https://drive.google.com/uc");
  url.searchParams.set("export", "download");
  url.searchParams.set("id", file.id);
  if (file.resourceKey) url.searchParams.set("resourcekey", file.resourceKey);
  const signal = AbortSignal.timeout(15_000);
  try {
    for (let hops = 0; hops < 4; hops++) {
      const r = await fetch(url, { redirect: "manual", signal, credentials: "omit" });
      if ([301, 302, 303, 307, 308].includes(r.status)) {
        await r.body?.cancel();
        const location = r.headers.get("location");
        if (!location) throw unavailable();
        const next = new URL(location, url);
        const allowed = (next.origin === "https://drive.google.com" && next.pathname === "/uc")
          || (next.origin === "https://drive.usercontent.google.com" && next.pathname === "/download");
        if (!allowed || next.username || next.password || next.searchParams.getAll("id").length !== 1 || next.searchParams.get("id") !== file.id) throw unavailable();
        url = next;
        continue;
      }
      if (!r.ok || !r.body || !/^(application\/(pdf|octet-stream))(?:\s*;|$)/i.test(r.headers.get("content-type") ?? "")) {
        await r.body?.cancel();
        throw unavailable();
      }
      const header = r.headers.get("content-disposition") ?? "";
      const utf8 = header.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
      let name = header.match(/filename="([^"]+)"/i)?.[1] ?? "Course PDF.pdf";
      if (utf8) try { name = decodeURIComponent(utf8); } catch { /* use ASCII name */ }
      if (Number(r.headers.get("content-length")) > MAX_SIZE.pdf) { await r.body.cancel(); throw tooLarge(); }
      const reader = r.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > MAX_SIZE.pdf) throw tooLarge();
          chunks.push(value);
        }
      } finally { await reader.cancel(); }
      const bytes = Buffer.concat(chunks, size);
      return { bytes, name };
    }
  } catch (e) {
    if (e instanceof ORPCError) throw e;
    throw unavailable();
  }
  throw unavailable();
}

export async function storeCoursePdf(change: Exclude<z.infer<typeof coursePdfChange>, { kind: "remove" }>) {
  const { bytes, name } = change.kind === "upload"
    ? { bytes: Buffer.from(await change.file.arrayBuffer()), name: change.file.name }
    : await downloadDrive(change.url);
  if (bytes.byteLength > MAX_SIZE.pdf) throw tooLarge();
  if (!/^%PDF-[12]\.\d/.test(bytes.subarray(0, 8).toString()) || !/%%EOF\s*$/.test(bytes.subarray(-1024).toString())) {
    throw new ORPCError("BAD_REQUEST", { message: "This isn’t a valid PDF. Save or export the file as a PDF and try again." });
  }
  const safeName = name.split(/[/\\]/).pop()?.replace(/\p{C}/gu, "").replace(/\.pdf$/i, "").trim().slice(0, 150) || "Course PDF";
  const key = `course-pdfs/${crypto.randomUUID()}.pdf`;
  await s3.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: bytes, ContentType: "application/pdf", ContentLength: bytes.length }));
  return { key, name: `${safeName}.pdf`, size: bytes.length };
}

export function readCoursePdf(key: string, range?: string) {
  return s3.send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Range: range }));
}
