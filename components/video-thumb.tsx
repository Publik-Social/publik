/**
 * Still frame for a video tile. Uses the poster image when there is one;
 * otherwise the clip itself, muted and metadata-only, seeked a hair past 0
 * (`#t=0.1`) so browsers — Safari included — paint the first frame instead
 * of an empty box. Poster grabbing in the composer is best-effort (it gives
 * up on timeouts and undecodable clips), so this fallback is the normal path
 * for some uploads, and for remote videos that ship without a preview.
 * Purely presentational: the parent owns clicks, so the element ignores
 * pointer events and never shows its own controls.
 */
export function VideoThumb({
  src,
  poster,
  alt,
  className = "",
}: {
  src: string | null;
  poster?: string | null;
  alt?: string | null;
  className?: string;
}) {
  if (poster) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={poster} alt={alt ?? ""} loading="lazy" className={`h-full w-full object-cover ${className}`} />;
  }
  if (!src) return null;
  return (
    <video
      src={`${src.split("#")[0]}#t=0.1`}
      preload="metadata"
      muted
      playsInline
      disablePictureInPicture
      tabIndex={-1}
      aria-label={alt ?? "Video"}
      className={`pointer-events-none h-full w-full object-cover ${className}`}
    />
  );
}
