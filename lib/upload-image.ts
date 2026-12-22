/**
 * Browser-side image upload (composer, article editor): shrink to a max
 * edge (rotation-aware), JPEG q≈0.82, then POST to /api/media, so there's
 * no server-action size limit. Un-decodable files (HEIC in some browsers)
 * go up as they are; the 20 MB cap still applies.
 */
export async function compressImage(file: File, max = 1600): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) throw new Error("encode failed");
    return blob;
  } catch {
    return file;
  }
}

/** Upload an image; returns its media id, or null if the upload failed. Throws the server's words when her storage is full. */
export async function uploadImage(blob: Blob, name = "image.jpg"): Promise<string | null> {
  const form = new FormData();
  form.append("file", new File([blob], name, { type: blob.type || "image/jpeg" }));
  let res: Response;
  let json: { id?: string; error?: string };
  try {
    res = await fetch("/api/media", { method: "POST", body: form });
    json = await res.json();
  } catch {
    return null;
  }
  if (res.status === 507) throw new Error(json.error ?? "Your storage is full.");
  return res.ok ? (json.id ?? null) : null;
}
