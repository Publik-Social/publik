/** A photo from somebody’s phone or computer, cut to the shape of a face picture and made small before it leaves. Null when the browser can't read it. */
export async function uprightPicture(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [w, h] = [480, 557];
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const pen = canvas.getContext("2d");
    if (!pen) return null;
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, w, h);
    // faces sit high in a picture
    pen.drawImage(img, (w - img.naturalWidth * scale) / 2, (h - img.naturalHeight * scale) * 0.25, img.naturalWidth * scale, img.naturalHeight * scale);
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
