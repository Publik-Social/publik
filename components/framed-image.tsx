"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A post's photo frame follows the photo, as on Instagram: landscape stays
 * landscape, portrait stays portrait, cropped only past 1.91:1 (wide) or
 * 4:5 (tall). Dimensions aren't stored, so the frame holds 4:5 until the
 * image has loaded and then takes its shape. Grids keep a uniform crop.
 */
export const DEFAULT_FRAME = 4 / 5;

export function frameRatio(width: number, height: number): number {
  if (!width || !height) return DEFAULT_FRAME;
  return Math.min(1.91, Math.max(4 / 5, width / height));
}

/** The frame ratio for an image: attach `ref` and `onLoad` to the <img>. */
export function useImageFrame() {
  const [ratio, setRatio] = useState(DEFAULT_FRAME);
  const ref = useRef<HTMLImageElement>(null);
  const onLoad = useCallback(() => {
    const img = ref.current;
    if (img) setRatio(frameRatio(img.naturalWidth, img.naturalHeight));
  }, []);
  // a cached image can finish loading before hydration, when onLoad never fires
  useEffect(() => {
    if (ref.current?.complete) onLoad();
  }, [onLoad]);
  return { ratio, ref, onLoad };
}

/** One photo in its own frame (her photo cards, reposted photos). */
export function FramedImage({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  const { ratio, ref, onLoad } = useImageFrame();
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={ref} onLoad={onLoad} src={src} alt={alt} loading="lazy" style={{ aspectRatio: ratio }} className={`w-full object-cover ${className}`} />
  );
}
