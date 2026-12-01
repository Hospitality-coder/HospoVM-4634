import type { Context } from "hono";
import { ORPCError } from "@orpc/server";
import { requireMember } from "../middleware/auth";
import { readCoursePdf } from "../lib/course-pdf";
import { authorizedCoursePdf } from "./training";

export async function coursePdfStream(c: Context) {
  c.header("Cache-Control", "private, no-store");
  c.header("Access-Control-Allow-Origin", undefined);
  c.header("Access-Control-Allow-Credentials", undefined);
  c.header("Cross-Origin-Resource-Policy", "same-origin");
  try {
    const me = await requireMember(c.req.raw.headers);
    const moduleId = Number(c.req.param("moduleId"));
    const pdfId = Number(c.req.param("pdfId"));
    if (!Number.isSafeInteger(moduleId) || moduleId < 1 || !Number.isSafeInteger(pdfId) || pdfId < 1) return c.text("File not found.", 404);
    const file = await authorizedCoursePdf(me, moduleId, pdfId);
    const range = c.req.header("range");
    if (range && !/^bytes=(?:\d{1,10}-\d{0,10}|-\d{1,10})$/.test(range)) {
      c.header("Content-Range", `bytes */${file.size}`);
      return c.text("Invalid file range.", 416);
    }
    const object = await readCoursePdf(file.key, range).catch((e) => {
      if (e?.$metadata?.httpStatusCode === 416 || e?.name === "InvalidRange") return null;
      throw e;
    });
    if (!object) {
      c.header("Content-Range", `bytes */${file.size}`);
      return c.text("Invalid file range.", 416);
    }
    if (!object.Body) return c.text("File unavailable.", 502);
    const filename = (file.name ?? "Course PDF.pdf").replace(/[^\w. -]/g, "_");
    c.header("Content-Type", "application/pdf");
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Content-Disposition", `inline; filename="${filename}"`);
    c.header("Accept-Ranges", "bytes");
    if (object.ContentLength != null) c.header("Content-Length", String(object.ContentLength));
    if (object.ContentRange) c.header("Content-Range", object.ContentRange);
    return c.body(object.Body.transformToWebStream(), object.ContentRange ? 206 : 200);
  } catch (e) {
    if (e instanceof ORPCError) {
      if (e.status === 401) return c.text("Sign in to view this course PDF.", 401);
      if (e.status === 404) return c.text("File not found.", 404);
      return c.text("You don’t have access to this course PDF.", 403);
    }
    console.error("[course-pdf] read failed", e);
    return c.text("File temporarily unavailable.", 502);
  }
}
