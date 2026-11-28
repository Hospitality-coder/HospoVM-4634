let database: Promise<IDBDatabase> | undefined;
function open() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("otg-checklist-evidence", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("photos");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error("Device storage is blocked."));
  }).catch((e) => { database = undefined; throw e; });
  return database;
}

export async function readPhoto(key: string) {
  const db = await open();
  return new Promise<Blob | undefined>((resolve, reject) => {
    const r = db.transaction("photos").objectStore("photos").get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function writePhoto(key: string, blob: Blob | null) {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("photos", "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    if (blob) tx.objectStore("photos").put(blob, key);
    else tx.objectStore("photos").delete(key);
  });
}

export async function prepareProofPhoto(file: File) {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml" || file.size > 25 * 1024 ** 2) throw new Error("Choose a camera photo up to 25 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(img.naturalHeight, img.naturalWidth));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) throw new Error();
    return blob;
  } catch { throw new Error("Couldn’t read this photo. Try JPEG, PNG or a new camera photo."); }
  finally { URL.revokeObjectURL(url); }
}
