import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectsCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const s3 = new S3Client({
  region: "auto",
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: false,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
  },
});

const BUCKET = () => process.env.S3_BUCKET ?? "";

export const publicUrl = (key: string) => `https://${BUCKET()}.t3.tigrisfiles.io/${key}`;

/** Presigned PUT. Public files carry the public-read ACL; private ones (certificates) carry none. */
export async function presignPut(key: string, contentType: string, size: number, isPublic: boolean) {
  const cmd = new PutObjectCommand({
    Bucket: BUCKET(),
    Key: key,
    ContentType: contentType,
    ContentLength: size,
    ...(isPublic ? { ACL: "public-read" as const } : {}),
  });
  return getSignedUrl(s3, cmd, {
    expiresIn: 900,
    signableHeaders: new Set(isPublic ? ["x-amz-acl", "content-type", "content-length"] : ["content-type", "content-length"]),
  });
}

/** Short-lived link to a private file. Never store it — create one on each read. */
export async function presignGet(key: string, filename?: string | null, seconds = 60 * 60 * 4) {
  const cmd = new GetObjectCommand({
    Bucket: BUCKET(),
    Key: key,
    ...(filename ? { ResponseContentDisposition: `inline; filename="${filename.replace(/[^\w.\- ]/g, "_")}"` } : {}),
  });
  return getSignedUrl(s3, cmd, { expiresIn: seconds });
}

/** Size of an uploaded object, or null if it isn't there. */
export async function objectSize(key: string): Promise<number | null> {
  try {
    const r = await s3.send(new HeadObjectCommand({ Bucket: BUCKET(), Key: key }));
    return r.ContentLength ?? 0;
  } catch {
    return null;
  }
}

export async function deleteObjects(keys: string[]) {
  if (!keys.length) return;
  for (let i = 0; i < keys.length; i += 900) {
    await s3.send(new DeleteObjectsCommand({
      Bucket: BUCKET(),
      Delete: { Objects: keys.slice(i, i + 900).map((Key) => ({ Key })), Quiet: true },
    }));
  }
}
