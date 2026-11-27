export const readReportFile = (f: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
  r.onerror = () => reject(new Error("Couldn’t read the chosen file."));
  r.readAsDataURL(f);
});

export async function prepareReportPhoto(f: File, subject: string) {
  const standard = /\.(?:jpe?g|png|webp)$/i.test(f.name);
  if (standard && f.size <= 4 * 1024 * 1024) return f;
  const url = URL.createObjectURL(f);
  try {
    const image = new Image(); image.src = url;
    await image.decode();
    const ratio = Math.min(1, 3200 / Math.max(image.naturalHeight, image.naturalWidth));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio)); canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.94));
    if (!blob) throw new Error();
    return new File([blob], `${f.name.replace(/\.[^.]+$/, "").slice(0, 245) || "photo"}.jpg`, { type: "image/jpeg" });
  } catch { throw new Error(`Couldn’t open this photo. Try a JPEG, PNG or WebP of ${subject}.`); }
  finally { URL.revokeObjectURL(url); }
}
