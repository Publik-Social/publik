/**
 * Browser-side video helpers for the composers: read a clip's size and
 * grab a poster frame from its first moments (<video> + canvas). Nothing
 * is transcoded; the clip goes up as it is.
 */

export type PosterResult = { blob: Blob | null; width: number; height: number };

/** A poster frame (JPEG, at most 1280 wide) plus the clip's own width and height. */
export async function makePoster(file: File): Promise<PosterResult> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  let width = 0;
  let height = 0;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => {
        width = video.videoWidth;
        height = video.videoHeight;
        video.currentTime = Math.min(0.5, (video.duration || 1) / 10);
        resolve();
      };
      video.onerror = () => reject(new Error("decode failed"));
      setTimeout(() => reject(new Error("poster timeout")), 8000);
    });
    await new Promise<void>((resolve, reject) => {
      video.onseeked = () => resolve();
      setTimeout(() => reject(new Error("poster timeout")), 8000);
    });
    const canvas = document.createElement("canvas");
    const w = Math.min(1280, width || 1280);
    const scale = w / (width || 1280);
    canvas.width = w;
    canvas.height = Math.round((height || 720) * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return { blob: null, width, height };
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.85));
    return { blob, width, height };
  } catch {
    // the poster is optional: the player shows the first frame itself
    return { blob: null, width, height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const VIDEO_LIMIT_MB = 50;

/** Upload a clip as it is; returns its media id or throws with the server's reason. */
export async function uploadVideo(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/media", { method: "POST", body: form });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "upload failed");
  return ((await res.json()) as { id: string }).id;
}
