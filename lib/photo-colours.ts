import { contrast, type StoryGround } from "@/lib/story-style";

/** hue, saturation and lightness, 0..1 each, as #rrggbb */
export function hsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + h * 12) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/**
 * Grounds for a story out of a picture's pixels (RGBA): its two strongest
 * hues, each as a soft ground with dark words and a deep one with light
 * words. The hue is the picture's, the lightness is ours, so the words
 * always read well.
 */
export function groundsFrom(pixels: Uint8ClampedArray): StoryGround[] {
  const hues = Array.from({ length: 18 }, () => ({ weight: 0, saturation: 0 }));
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    const l = (max + min) / 2;
    // greys, near black and near white have no hue worth using
    if (chroma < 0.06 || l < 0.1 || l > 0.95) continue;
    const hue = (max === r ? (g - b) / chroma + 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4) / 6;
    const bin = hues[Math.floor((hue % 1) * 18)];
    bin.weight += chroma;
    bin.saturation += (chroma / (1 - Math.abs(2 * l - 1))) * chroma;
  }
  const found = hues
    .map((b, i) => ({ hue: (i + 0.5) / 18, weight: b.weight, saturation: b.weight ? b.saturation / b.weight : 0 }))
    .filter((b) => b.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 2);
  // a black and white picture: a warm grey
  return (found.length > 0 ? found : [{ hue: 0.1, saturation: 0.1 }]).flatMap(({ hue, saturation }) => {
    const s = Math.min(0.6, Math.max(0.12, saturation));
    const grounds = [
      { bg: hsl(hue, s * 0.8, 0.84), ink: hsl(hue, s, 0.17) },
      { bg: hsl(hue, s * 0.75, 0.27), ink: hsl(hue, s * 0.6, 0.94) },
    ];
    return grounds.filter((g) => contrast(g.bg, g.ink) >= 4.5);
  });
}

/** The same, from a picture's address in the browser; none if it can't be read. */
export async function photoGrounds(src: string): Promise<StoryGround[]> {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext("2d");
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, 48, 48);
    return groundsFrom(ctx.getImageData(0, 0, 48, 48).data);
  } catch {
    return [];
  }
}
