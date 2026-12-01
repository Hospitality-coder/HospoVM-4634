/** Recognized Google Drive file URLs, not folders or native Docs/Sheets. */
export function driveFile(raw: string) {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (url.origin !== "https://drive.google.com" || url.username || url.password) return null;
  const id = url.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/(?:view|preview|edit))?\/?$/)?.[1]
    ?? (/^\/(?:open|uc)\/?$/.test(url.pathname) ? url.searchParams.get("id") : null);
  const resourceKey = url.searchParams.get("resourcekey");
  if (!id || !/^[\w-]{1,160}$/.test(id) || (resourceKey !== null && !/^[\w-]{1,200}$/.test(resourceKey))) return null;
  return { id, resourceKey };
}

export function drivePreview(raw: string) {
  const file = driveFile(raw);
  if (!file) return null;
  const url = new URL(`https://drive.google.com/file/d/${file.id}/preview`);
  if (file.resourceKey) url.searchParams.set("resourcekey", file.resourceKey);
  return url.href;
}
